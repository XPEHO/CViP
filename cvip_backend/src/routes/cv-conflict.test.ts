/** Master CV against concurrent changes: a save made on an outdated CV is refused, and a read never mixes two states. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  createAccount,
  insertConsultant,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
let consultant: ApiClient
let consultantId: string

before(async () => {
  database = await startTestDatabase()
  consultantId = await insertConsultant(database, 'conflit@example.com')
  await createAccount(database, 'conflit@example.com', ['consultant'], consultantId)
  server = await startTestServer()
  consultant = await signIn(server.api, 'conflit@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

/** Master CV as the consultant reads it. */
const read = async () => {
  const res = await consultant.get(`/consultants/${consultantId}/cv`)
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return res.body
}

/** Saves `content` as typed on the CV read at `updatedAt`. */
const save = (content: object, updatedAt: unknown) =>
  consultant.put(`/consultants/${consultantId}/cv`, { content, updated_at: updatedAt })

/** Waits until a query of the application waits for a lock. */
const untilBlocked = async () => {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const { rowCount } = await database.pool.query(
      `SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
    )
    if (rowCount) return
    await sleep(10)
  }
  assert.fail('aucune lecture en attente')
}

describe('enregistrement sur un CV maître périmé', () => {
  test('un enregistrement sans la date du CV lu est refusé', async () => {
    const res = await consultant.put(`/consultants/${consultantId}/cv`, {
      content: (await read()).content,
    })
    assert.equal(res.status, 400)
    assert.equal(res.body.code, 'VALIDATION_ERROR')
  })

  test('un CV modifié depuis sa lecture n’est pas écrasé, et rien n’est créé', async () => {
    const opened = await read()
    const first = await save({ ...opened.content, job_title: 'Architecte' }, opened.updated_at)
    assert.equal(first.status, 200, JSON.stringify(first.body))

    const late = await save(
      { ...opened.content, summary: 'Saisie tardive', skills: [{ name: 'Compétence tardive' }] },
      opened.updated_at,
    )
    assert.equal(late.status, 409)
    assert.equal(late.body.code, 'CV_CONFLICT')

    const { content } = await read()
    assert.equal(content.job_title, 'Architecte')
    assert.equal(content.summary, '')
    const { rowCount } = await database.pool.query(
      `SELECT 1 FROM skill WHERE name = 'Compétence tardive'`,
    )
    assert.equal(rowCount, 0)
  })

  test('la réponse d’un enregistrement donne la date à renvoyer au suivant', async () => {
    const opened = await read()
    const first = await save(
      { ...opened.content, job_title: 'Cheffe de projet' },
      opened.updated_at,
    )
    const second = await save(
      { ...first.body.content, job_title: 'Product Owner' },
      first.body.updated_at,
    )
    assert.equal(second.status, 200, JSON.stringify(second.body))
  })

  test('de deux enregistrements simultanés faits sur la même lecture, un seul passe', async () => {
    const opened = await read()
    const results = await Promise.all(
      ['Testeuse', 'Développeuse'].map((job_title) =>
        save({ ...opened.content, job_title }, opened.updated_at),
      ),
    )
    assert.deepEqual(results.map((res) => res.status).sort(), [200, 409])
  })
})

describe('lecture du CV maître', () => {
  test('un enregistrement intercalé au milieu d’une lecture ne change pas ce qu’elle renvoie', async () => {
    const opened = await read()
    const experience = {
      kind: 'previous',
      company: 'Société avant',
      title: 'Consultante',
      start_date: '2020-01-01',
      end_date: '2021-01-01',
    }
    const saved = await save(
      { ...opened.content, job_title: 'Avant', experiences: [experience] },
      opened.updated_at,
    )
    assert.equal(saved.status, 200, JSON.stringify(saved.body))

    const writer = await database.pool.connect()
    try {
      await writer.query('BEGIN')
      // Stops the reader at the experiences, read after the title.
      await writer.query('LOCK TABLE cv_experience IN ACCESS EXCLUSIVE MODE')
      const reading = read()
      await untilBlocked()
      await writer.query(`UPDATE master_cv SET job_title_fr = 'Après' WHERE consultant_id = $1`, [
        consultantId,
      ])
      await writer.query(
        `UPDATE cv_experience SET company = 'Société après'
         WHERE cv_id = (SELECT id FROM master_cv WHERE consultant_id = $1)`,
        [consultantId],
      )
      await writer.query('COMMIT')
      const { content } = await reading
      assert.deepEqual(
        [content.job_title, content.experiences[0].company],
        ['Avant', 'Société avant'],
      )
    } finally {
      writer.release()
    }
  })
})
