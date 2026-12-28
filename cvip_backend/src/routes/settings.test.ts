import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAccount,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
let admin: ApiClient
let hr: ApiClient
let sales: ApiClient

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'rh@example.com', ['hr'])
  await createAccount(database, 'commercial@example.com', ['commercial'])
  server = await startTestServer()
  admin = await signIn(server.api, 'admin@example.com')
  hr = await signIn(server.api, 'rh@example.com')
  sales = await signIn(server.api, 'commercial@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('réglages de l’application', () => {
  test('tout utilisateur connecté les lit, avec les valeurs de départ', async () => {
    const res = await sales.get('/settings')
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { stale_after_days: 180, retention_days: 30 })
  })

  test('une session est nécessaire', async () => {
    assert.equal((await server.api.get('/settings')).status, 401)
  })

  test('un administrateur en change un sans toucher à l’autre', async () => {
    const res = await admin.patch('/settings', { stale_after_days: 90 })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.deepEqual(res.body, { stale_after_days: 90, retention_days: 30 })
    await admin.patch('/settings', { retention_days: 45 })
    assert.deepEqual((await sales.get('/settings')).body, {
      stale_after_days: 90,
      retention_days: 45,
    })
  })

  test('les autres rôles sont refusés', async () => {
    for (const client of [hr, sales]) {
      const res = await client.patch('/settings', { stale_after_days: 10 })
      assert.equal(res.status, 403)
      assert.equal(res.body.code, 'FORBIDDEN')
    }
  })

  test('seul un nombre entier de jours, supérieur à zéro, est accepté', async () => {
    for (const value of [0, -1, 1.5, '30', null, 100_000]) {
      const res = await admin.patch('/settings', { stale_after_days: value })
      assert.equal(res.status, 400, `valeur ${JSON.stringify(value)}`)
    }
    assert.equal((await admin.patch('/settings', {})).status, 400)
    assert.equal((await admin.patch('/settings', { autre: 1 })).status, 400)
  })
})
