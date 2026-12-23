/** PDF of the master CV: who may download it, and the name of the file. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { masterPdfName } from '../controllers/cv.controller.ts'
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
let colleague: ApiClient
let consultantId: string

before(async () => {
  database = await startTestDatabase()
  consultantId = await insertConsultant(database, 'camille@example.com')
  await createAccount(database, 'camille@example.com', ['consultant'], consultantId)
  const other = await insertConsultant(database, 'alex@example.com')
  await createAccount(database, 'alex@example.com', ['consultant'], other)
  server = await startTestServer()
  consultant = await signIn(server.api, 'camille@example.com')
  colleague = await signIn(server.api, 'alex@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('PDF du CV maître', () => {
  test('le consultant télécharge le sien', async () => {
    const { status, body } = await consultant.get(`/consultants/${consultantId}/cv/pdf`)

    assert.equal(status, 200)
    assert.match(body as string, /^%PDF/)
  })

  test('un autre consultant ne l’obtient pas, et un consultant inconnu n’en a pas', async () => {
    const forbidden = await colleague.get(`/consultants/${consultantId}/cv/pdf`)
    const unknown = await consultant.get('/consultants/00000000-0000-0000-0000-000000000000/cv/pdf')

    assert.equal(forbidden.status, 403)
    assert.equal(unknown.status, 403)
  })

  test('le fichier porte le nom du consultant, sans caractère interdit', () => {
    assert.equal(
      masterPdfName({ lastName: 'De la Tour', firstName: 'Zoé/Anne' }),
      'De_la_Tour-Zoé_Anne-CV.pdf',
    )
  })
})
