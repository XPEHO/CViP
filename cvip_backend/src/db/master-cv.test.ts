import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { PoolClient } from 'pg'
import { startTestDatabase } from '../test-utils/integration.ts'
import type { TestDatabase } from '../test-utils/integration.ts'

// Ephemeral database owned by this file; each test also runs in a rolled-back transaction.
let database: TestDatabase
let client: PoolClient

before(async () => {
  database = await startTestDatabase()
  client = await database.pool.connect()
})

after(async () => {
  client.release()
  await database.stop()
})

const inTransaction = (fn: () => Promise<void>) => async () => {
  await client.query('BEGIN')
  try {
    await fn()
  } finally {
    await client.query('ROLLBACK')
  }
}

const createCv = async () => {
  const {
    rows: [consultant],
  } = await client.query(
    `INSERT INTO consultant (first_name, last_name, email)
     VALUES ('Ada', 'Lovelace', 'ada@example.com') RETURNING id`,
  )
  const {
    rows: [cv],
  } = await client.query(
    `INSERT INTO master_cv (consultant_id, job_title_fr, summary_fr)
     VALUES ($1, 'Développeuse', '**Experte** :\n- Vue\n- Node') RETURNING id, updated_at`,
    [consultant.id],
  )
  return cv
}

test(
  'un CV maître complet peut être saisi',
  inTransaction(async () => {
    const cv = await createCv()
    const {
      rows: [skill],
    } = await client.query(`INSERT INTO skill (name) VALUES ('Vue.js') RETURNING id`)
    const {
      rows: [level],
    } = await client.query(`SELECT id FROM skill_level WHERE label_fr = 'Expert'`)
    const {
      rows: [sector],
    } = await client.query(`INSERT INTO sector (name_fr) VALUES ('Banque') RETURNING id`)

    await client.query(
      'INSERT INTO cv_skill (cv_id, skill_id, level_id, years) VALUES ($1, $2, $3, 5)',
      [cv.id, skill.id, level.id],
    )
    await client.query('INSERT INTO cv_sector (cv_id, sector_id) VALUES ($1, $2)', [
      cv.id,
      sector.id,
    ])
    await client.query(
      `INSERT INTO cv_language (cv_id, language_code, level) VALUES ($1, 'en', 'C1')`,
      [cv.id],
    )
    await client.query(
      `INSERT INTO cv_education (cv_id, degree_fr, school, year) VALUES ($1, 'Master', 'INSA', 2015)`,
      [cv.id],
    )
    await client.query(`INSERT INTO cv_training (cv_id, title) VALUES ($1, 'Clean Code')`, [cv.id])
    await client.query(
      `INSERT INTO cv_certification (cv_id, title, obtained_on, expires_on) VALUES ($1, 'AWS SAA', '2022-01-01', '2025-01-01')`,
      [cv.id],
    )
    const {
      rows: [xp],
    } = await client.query(
      `INSERT INTO cv_experience (cv_id, company, title_fr, start_date, description_fr, sector_id)
     VALUES ($1, 'Client', 'Lead dev', '2020-01-01', '- Refonte du front', $2) RETURNING id`,
      [cv.id, sector.id],
    )
    await client.query(
      'INSERT INTO cv_experience_skill (experience_id, skill_id) VALUES ($1, $2)',
      [xp.id, skill.id],
    )

    const { rows } = await client.query(
      `SELECT c.last_name FROM consultant c
     JOIN master_cv m ON m.consultant_id = c.id
     JOIN cv_skill s ON s.cv_id = m.id
     WHERE s.skill_id = $1`,
      [skill.id],
    )
    assert.deepEqual(rows, [{ last_name: 'Lovelace' }])
  }),
)

test(
  'le HTML est refusé dans les textes Markdown',
  inTransaction(async () => {
    const cv = await createCv()
    await assert.rejects(
      client.query(`UPDATE master_cv SET summary_fr = '<script>alert(1)</script>' WHERE id = $1`, [
        cv.id,
      ]),
      { code: '23514' },
    )
  }),
)

test(
  "un consultant n'a qu'un seul CV maître",
  inTransaction(async () => {
    await createCv()
    await assert.rejects(
      client.query(
        `INSERT INTO master_cv (consultant_id) SELECT id FROM consultant WHERE email = 'ada@example.com'`,
      ),
      { code: '23505' },
    )
  }),
)

test(
  'les doublons du référentiel de compétences sont refusés sans tenir compte de la casse',
  inTransaction(async () => {
    await client.query(`INSERT INTO skill (name) VALUES ('React')`)
    await assert.rejects(client.query(`INSERT INTO skill (name) VALUES ('react')`), {
      code: '23505',
    })
  }),
)

test(
  'modifier une rubrique met à jour la date du CV maître',
  inTransaction(async () => {
    const cv = await createCv()
    // now() is frozen inside a transaction: the date is moved back to observe the change,
    // with the trigger that would reset it to now() disabled.
    await client.query('ALTER TABLE master_cv DISABLE TRIGGER master_cv_set_updated_at')
    await client.query(`UPDATE master_cv SET updated_at = '2000-01-01' WHERE id = $1`, [cv.id])
    await client.query('ALTER TABLE master_cv ENABLE TRIGGER master_cv_set_updated_at')

    await client.query(
      `INSERT INTO cv_language (cv_id, language_code, level) VALUES ($1, 'de', 'B1')`,
      [cv.id],
    )

    const {
      rows: [{ updated_at }],
    } = await client.query('SELECT updated_at FROM master_cv WHERE id = $1', [cv.id])
    assert.ok(updated_at > new Date('2000-01-02'))
  }),
)

test('la date du CV maître est celle de l’écriture, pas du début de la transaction', async () => {
  const other = await database.pool.connect()
  try {
    const {
      rows: [consultant],
    } = await client.query(
      `INSERT INTO consultant (first_name, last_name, email)
       VALUES ('Grace', 'Hopper', 'grace@example.com') RETURNING id`,
    )
    const {
      rows: [cv],
    } = await client.query('INSERT INTO master_cv (consultant_id) VALUES ($1) RETURNING id', [
      consultant.id,
    ])
    await client.query('BEGIN')
    await client.query('SELECT now()')
    await other.query(`UPDATE master_cv SET summary_fr = 'Première' WHERE id = $1`, [cv.id])
    const {
      rows: [first],
    } = await other.query('SELECT updated_at::text AS at FROM master_cv WHERE id = $1', [cv.id])
    await client.query(`UPDATE master_cv SET summary_fr = 'Seconde' WHERE id = $1`, [cv.id])
    await client.query('COMMIT')

    const { rows } = await other.query(
      'SELECT updated_at > $2::timestamptz AS later FROM master_cv WHERE id = $1',
      [cv.id, first.at],
    )
    assert.deepEqual(rows, [{ later: true }])
  } finally {
    await client.query('ROLLBACK')
    other.release()
  }
})
