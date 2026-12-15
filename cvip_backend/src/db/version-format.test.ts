import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, migrateBefore, startTestDatabase } from '../test-utils/integration.ts'
import type { TestDatabase } from '../test-utils/integration.ts'

// Ephemeral database owned by this file: the test moves the schema down and up again.
let database: TestDatabase

before(async () => {
  database = await startTestDatabase()
})

after(async () => {
  await database.stop()
})

/** Migration that moves the stored versions to the format 2. */
const FORMAT_2_MIGRATION = '1796600000000_cv-charte-xpeho'

/** Version stored in format 1, before the XPEHO template. */
const FORMAT_1 = {
  content: {
    firstName: 'Camille',
    lastName: 'Exemple',
    jobTitle: 'Développeuse',
    yearsOfExperience: 7,
    photoUrl: null,
    summary: 'Profil',
    skills: [
      { name: 'vue.js', level: 5, years: 6, featured: true },
      { name: 'Inconnue', level: null, years: null },
    ],
    languages: [],
    education: [],
    certifications: [],
    experiences: [
      {
        company: 'Client fictif',
        title: 'Lead',
        startDate: '2024-01-01',
        endDate: null,
        description: '',
        skills: [],
      },
    ],
    sectors: [],
    interests: '',
  },
  layout: { order: ['summary', 'skills', 'experience'], hidden: ['skills'], anonymized: false },
}

test('les versions stockées passent au format 2 puis en reviennent, sans changer leur date', async () => {
  const { pool, url } = database
  // Back before the migration of the format 2, and so before the ones that follow it.
  await migrateBefore(url, FORMAT_2_MIGRATION)
  await pool.query(`INSERT INTO skill (name, category) VALUES ('Vue.js', 'Front-end')`)
  const {
    rows: [consultant],
  } = await pool.query(
    `INSERT INTO consultant (first_name, last_name, email)
     VALUES ('Camille', 'Exemple', 'format@example.com') RETURNING id`,
  )
  const {
    rows: [version],
  } = await pool.query(
    `INSERT INTO cv_version (consultant_id, name, content, layout, document_format, source_updated_at, updated_at)
     VALUES ($1, 'AO', $2, $3, 1, now(), '2026-01-01T00:00:00Z') RETURNING id`,
    [consultant.id, FORMAT_1.content, FORMAT_1.layout],
  )
  /** Stored document of the version. */
  const stored = async () =>
    (
      await pool.query(
        'SELECT content, layout, document_format, updated_at FROM cv_version WHERE id = $1',
        [version.id],
      )
    ).rows[0]

  await migrate(url, 'up')
  const upgraded = await stored()
  assert.equal(upgraded.document_format, 2)
  assert.equal(upgraded.content.aiExpertise, '')
  assert.deepEqual(
    upgraded.content.skills.map((s: { category: unknown }) => s.category),
    ['Front-end', null],
  )
  assert.equal(upgraded.content.skills[0].featured, true)
  assert.equal(upgraded.content.experiences[0].kind, 'mission')
  assert.deepEqual(upgraded.layout, {
    order: ['summary', 'skills', 'aiExpertise', 'experience'],
    hidden: ['skills'],
    featuredCategories: [],
    anonymized: false,
  })
  assert.equal(upgraded.updated_at.toISOString(), '2026-01-01T00:00:00.000Z')

  await migrateBefore(url, FORMAT_2_MIGRATION)
  const downgraded = await stored()
  assert.equal(downgraded.document_format, 1)
  assert.deepEqual(downgraded.content, FORMAT_1.content)
  assert.deepEqual(downgraded.layout, FORMAT_1.layout)
  assert.equal(downgraded.updated_at.toISOString(), '2026-01-01T00:00:00.000Z')
  await migrate(url, 'up')
})
