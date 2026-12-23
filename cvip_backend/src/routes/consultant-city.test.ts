/** City of a consultant: written apart from the CV, read with it and in the list, and suggested to the next one. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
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

describe('ville du consultant', () => {
  test('elle se lit avec le CV et dans la liste, sans toucher à la date du CV', async () => {
    const id = await insertConsultant(database, 'ville@example.com')
    const before = await admin.get(`/consultants/${id}/cv`)
    assert.equal(before.body.city, null)

    const saved = await admin.put(`/consultants/${id}/city`, { city: '  Lille ' })

    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    assert.deepEqual(saved.body, { city: 'Lille' })
    const after = await admin.get(`/consultants/${id}/cv`)
    assert.equal(after.body.city, 'Lille')
    assert.equal(after.body.updated_at, before.body.updated_at)
    const list = await sales.get('/consultants')
    const listed = list.body.find((consultant: { id: string }) => consultant.id === id)
    assert.equal(listed.city, 'Lille')
  })

  test('une saisie vide l’efface', async () => {
    const id = await insertConsultant(database, 'vide@example.com')
    await admin.put(`/consultants/${id}/city`, { city: 'Nantes' })

    const cleared = await admin.put(`/consultants/${id}/city`, { city: '   ' })

    assert.deepEqual(cleared.body, { city: null })
  })

  test('les villes déjà saisies sont proposées, une fois chacune et dans l’ordre', async () => {
    for (const [tag, city] of [
      ['a', 'Rennes'],
      ['b', 'Amiens'],
      ['c', 'Rennes'],
    ] as const) {
      const id = await insertConsultant(database, `${tag}-ville@example.com`)
      await admin.put(`/consultants/${id}/city`, { city })
    }

    const { status, body } = await sales.get('/consultants/cities')

    assert.equal(status, 200)
    const cities = body as string[]
    assert.deepEqual(
      cities.filter((city) => ['Amiens', 'Rennes'].includes(city)),
      ['Amiens', 'Rennes'],
    )
  })

  test('elle ne s’écrit ni par un commercial, ni trop longue, ni sur un consultant inconnu', async () => {
    const id = await insertConsultant(database, 'refus@example.com')

    const forbidden = await sales.put(`/consultants/${id}/city`, { city: 'Lyon' })
    const tooLong = await admin.put(`/consultants/${id}/city`, { city: 'a'.repeat(101) })
    const missing = await admin.put(`/consultants/${id}/city`, {})
    const unknown = await admin.put('/consultants/00000000-0000-0000-0000-000000000000/city', {
      city: 'Lyon',
    })

    assert.equal(forbidden.status, 403)
    assert.equal(tooLong.status, 400)
    assert.equal(missing.status, 400)
    assert.equal(unknown.status, 404)
  })
})
