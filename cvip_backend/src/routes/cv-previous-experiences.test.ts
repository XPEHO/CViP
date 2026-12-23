/** Previous experiences of a CV: the mention « Alternance » or « Stage », and the end date they must carry. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAccount,
  insertConsultant,
  putCv,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
let admin: ApiClient
let sales: ApiClient

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'commercial@example.com', ['commercial'])
  server = await startTestServer()
  admin = await signIn(server.api, 'admin@example.com')
  sales = await signIn(server.api, 'commercial@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

/** Previous experience as sent to the API. */
const previous = (values: Record<string, unknown> = {}) => ({
  kind: 'previous',
  company: 'Société fictive',
  title: 'Développeuse',
  start_date: '2020-09-01',
  end_date: '2021-08-01',
  ...values,
})

/** New consultant; `save` replaces their experiences and keeps the rest of the CV. */
async function consultantCv(tag: string) {
  const consultantId = await insertConsultant(database, `${tag}@example.com`)
  const path = `/consultants/${consultantId}/cv`
  const save = async (experiences: unknown[]) => {
    const { body } = await admin.get(path)
    return putCv(admin, path, { content: { ...body.content, experiences } })
  }
  return { consultantId, path, save }
}

describe('mention « Alternance » ou « Stage »', () => {
  test('elle s’enregistre sur une expérience antérieure et s’écrit sur le CV', async () => {
    const { path, save } = await consultantCv('mention')

    const saved = await save([previous({ contract: 'apprenticeship' })])

    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    assert.equal(saved.body.content.experiences[0].contract, 'apprenticeship')
    const preview = await admin.get(`${path}/preview`)
    assert.match(preview.body, /Société fictive \(alternance\)/)
    const removed = await save([previous()])
    assert.equal('contract' in removed.body.content.experiences[0], false)
  })

  test('elle est refusée sur une mission XPEHO, et les autres valeurs aussi', async () => {
    const { save } = await consultantCv('mention-refus')

    for (const experience of [
      previous({ kind: 'mission', contract: 'internship' }),
      previous({ contract: 'freelance' }),
    ]) {
      const res = await save([experience])
      assert.equal(res.status, 400, JSON.stringify(res.body))
      assert.equal(res.body.code, 'VALIDATION_ERROR')
    }
  })

  test('son changement sur le CV maître est un écart que la version peut reprendre', async () => {
    const { consultantId, save } = await consultantCv('mention-ecart')
    await save([previous()])
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })

    await save([previous({ contract: 'internship' })])

    const diff = await sales.get(`/versions/${version.body.id}/diff`)
    const [entry] = diff.body.sections[0].entries
    assert.deepEqual(entry.changes, [{ field: 'contract', before: null, after: 'internship' }])
    const resynced = await sales.post(`/versions/${version.body.id}/resync`, { take: [entry.id] })
    assert.equal(resynced.body.content.experiences[0].contract, 'internship')
  })
})

describe('date de fin d’une expérience antérieure', () => {
  test('une nouvelle expérience antérieure sans date de fin est refusée', async () => {
    const { save } = await consultantCv('fin-absente')

    const res = await save([previous({ end_date: null })])

    assert.equal(res.status, 400, JSON.stringify(res.body))
    assert.equal(res.body.code, 'VALIDATION_ERROR')
  })

  test('celle déjà enregistrée sans date de fin est gardée, sans en permettre une autre', async () => {
    const { consultantId, save } = await consultantCv('fin-ancienne')
    await save([previous()])
    await database.pool.query(
      `UPDATE cv_experience SET end_date = NULL
       WHERE cv_id = (SELECT id FROM master_cv WHERE consultant_id = $1)`,
      [consultantId],
    )
    const old = previous({ end_date: null, title: 'Intitulé corrigé' })

    const kept = await save([old])
    assert.equal(kept.status, 200, JSON.stringify(kept.body))
    const another = await save([old, previous({ end_date: null, company: 'Autre société' })])
    assert.equal(another.body.code, 'VALIDATION_ERROR')
  })

  test('une mission XPEHO reste sans date de fin tant qu’elle est en cours', async () => {
    const { save } = await consultantCv('fin-mission')

    const res = await save([previous({ kind: 'mission', end_date: null })])

    assert.equal(res.status, 200, JSON.stringify(res.body))
  })
})
