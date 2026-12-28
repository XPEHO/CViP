import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  TEST_PASSWORD,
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

/** Creates a consultant account through the API. */
const consultant = async (email: string) => {
  const res = await admin.post('/users', {
    email,
    roles: ['consultant'],
    first_name: 'Camille',
    last_name: 'Exemple',
  })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body as { id: string; consultant_id: string; temporary_password: string }
}

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'rh@example.com', ['hr'])
  server = await startTestServer()
  admin = await signIn(server.api, 'admin@example.com')
  hr = await signIn(server.api, 'rh@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('modification d’un compte', () => {
  test('l’e-mail change l’identifiant de connexion et la fiche du consultant', async () => {
    const account = await consultant('avant@example.com')

    const res = await hr.patch(`/users/${account.id}`, { email: 'Apres@Example.com' })

    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.equal(res.body.email, 'apres@example.com')
    const login = await server.api.post('/auth/login', {
      email: 'apres@example.com',
      password: account.temporary_password,
    })
    assert.equal(login.status, 200)
    const record = await database.pool.query('SELECT email FROM consultant WHERE id = $1', [
      account.consultant_id,
    ])
    assert.equal(record.rows[0].email, 'apres@example.com')
  })

  test('un e-mail déjà pris est refusé, sans rien changer', async () => {
    const account = await consultant('libre@example.com')

    const res = await admin.patch(`/users/${account.id}`, { email: 'RH@example.com' })

    assert.equal(res.status, 409, JSON.stringify(res.body))
    assert.equal(res.body.code, 'USER_DUPLICATE')
    const record = await database.pool.query('SELECT email FROM consultant WHERE id = $1', [
      account.consultant_id,
    ])
    assert.equal(record.rows[0].email, 'libre@example.com')
  })

  test('le prénom et le nom d’un consultant se corrigent l’un sans l’autre', async () => {
    const account = await consultant('nom@example.com')

    const res = await hr.patch(`/users/${account.id}`, { last_name: 'Durand' })

    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.deepEqual([res.body.first_name, res.body.last_name], ['Camille', 'Durand'])
  })

  test('les RH ne changent pas l’e-mail d’un compte qui n’est pas celui d’un consultant', async () => {
    const other = await admin.post('/users', { email: 'com@example.com', roles: ['commercial'] })

    const res = await hr.patch(`/users/${other.body.id}`, { email: 'autre@example.com' })

    assert.equal(res.status, 403)
  })

  test('les droits de chaque rôle sont ceux que le serveur applique, lus par qui gère les comptes', async () => {
    const res = await hr.get('/users/permissions')

    assert.equal(res.status, 200, JSON.stringify(res.body))
    const rights = res.body as { capability: string; roles: string[] }[]
    assert.deepEqual(rights.find((r) => r.capability === 'manageSettings')?.roles, ['admin'])
    const account = await consultant('droits@example.com')
    const session = await signIn(server.api, 'droits@example.com', account.temporary_password)
    const changed = await session.patch('/auth/me/password', {
      current_password: account.temporary_password,
      new_password: TEST_PASSWORD,
    })
    assert.equal((await server.api.as(changed.session!).get('/users/permissions')).status, 403)
  })
})
