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
let api: ApiClient
let admin: ApiClient
let hr: ApiClient
let hrId = ''
let adminId = ''

/** Creates an account through the API and returns its id. */
const createAs = async (client: ApiClient, email: string, roles: string[]) => {
  const res = await client.post('/users', {
    email,
    roles,
    ...(roles.includes('consultant') ? { first_name: 'Test', last_name: 'Exemple' } : {}),
  })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body.id as string
}

before(async () => {
  database = await startTestDatabase()
  server = await startTestServer()
  api = server.api
  adminId = await createAccount(database, 'admin@example.com', ['admin'])
  hrId = await createAccount(database, 'hr@example.com', ['hr'])
  admin = await signIn(api, 'admin@example.com')
  hr = await signIn(api, 'hr@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('les RH gèrent les comptes consultant, l’administrateur tous les comptes', () => {
  test('un RH ne crée que des comptes consultant', async () => {
    for (const roles of [['admin'], ['hr'], ['commercial'], ['consultant', 'manager']]) {
      const res = await hr.post('/users', {
        email: 'refus@example.com',
        roles,
        first_name: 'Test',
        last_name: 'Refus',
      })
      assert.equal(res.body.code, 'FORBIDDEN', JSON.stringify(roles))
    }
    await createAs(hr, 'consultant-rh@example.com', ['consultant'])
    await createAs(admin, 'admin2@example.com', ['admin'])
    await createAs(admin, 'rh2@example.com', ['hr'])
  })

  test('un RH réinitialise et désactive un consultant, pas un autre compte', async () => {
    const consultant = await createAs(admin, 'gere@example.com', ['consultant'])
    assert.equal((await hr.post(`/users/${consultant}/reset-password`)).status, 200)
    assert.equal((await hr.patch(`/users/${consultant}`, { active: false })).status, 200)
    assert.equal((await hr.patch(`/users/${consultant}`, { active: true })).status, 200)

    for (const roles of [['admin'], ['commercial'], ['hr']]) {
      const target = await createAs(admin, `cible-${roles[0]}@example.com`, roles)
      assert.equal((await hr.post(`/users/${target}/reset-password`)).body.code, 'FORBIDDEN')
      assert.equal((await hr.patch(`/users/${target}`, { active: false })).body.code, 'FORBIDDEN')
      assert.equal((await admin.post(`/users/${target}/reset-password`)).status, 200)
      assert.equal((await admin.patch(`/users/${target}`, { active: false })).status, 200)
    }
  })

  test('la liste indique les comptes que le lecteur peut gérer', async () => {
    const consultant = await createAs(admin, 'liste@example.com', ['consultant'])
    const manageable = async (client: ApiClient, id: string) =>
      ((await client.get('/users')).body as { id: string; manageable: boolean }[]).find(
        (account) => account.id === id,
      )?.manageable
    assert.equal(await manageable(hr, consultant), true)
    assert.equal(await manageable(hr, adminId), false)
    assert.equal(await manageable(hr, hrId), false)
    assert.equal(await manageable(admin, adminId), true)
  })
})

describe('changement des rôles d’un compte', () => {
  test('seul un administrateur change les rôles, effectifs dès la requête suivante', async () => {
    const id = await createAccount(database, 'vente@example.com', ['commercial'])
    const created = await signIn(api, 'vente@example.com')
    assert.equal((await created.get('/users')).body.code, 'FORBIDDEN')
    assert.equal(
      (await hr.patch(`/users/${id}`, { roles: ['commercial', 'hr'] })).body.code,
      'FORBIDDEN',
    )

    const promoted = await admin.patch(`/users/${id}`, { roles: ['commercial', 'hr'] })
    assert.equal(promoted.status, 200, JSON.stringify(promoted.body))
    assert.deepEqual(promoted.body.roles, ['commercial', 'hr'])
    assert.equal((await created.get('/users')).status, 200)

    const demoted = await admin.patch(`/users/${id}`, { roles: ['manager'] })
    assert.deepEqual(demoted.body.roles, ['manager'])
    assert.equal((await created.get('/users')).body.code, 'FORBIDDEN')
  })

  test('un RH ne donne pas de rôle, même à un consultant', async () => {
    const consultant = await createAs(admin, 'promu@example.com', ['consultant'])
    assert.equal(
      (await hr.patch(`/users/${consultant}`, { roles: ['consultant', 'commercial'] })).body.code,
      'FORBIDDEN',
    )
  })

  test('personne ne change ses propres rôles ni ne se désactive', async () => {
    assert.equal((await admin.patch(`/users/${adminId}`, { roles: ['hr'] })).body.code, 'FORBIDDEN')
    assert.equal((await admin.patch(`/users/${adminId}`, { active: false })).body.code, 'FORBIDDEN')
  })

  test('refuse des rôles invalides ou une requête vide', async () => {
    const target = await createAs(admin, 'valide@example.com', ['commercial'])
    for (const roles of [[], ['hr', 'hr'], ['comptable'], 'hr']) {
      const res = await admin.patch(`/users/${target}`, { roles })
      assert.equal(res.body.code, 'VALIDATION_ERROR', JSON.stringify(roles))
    }
    assert.equal((await admin.patch(`/users/${target}`, {})).body.code, 'VALIDATION_ERROR')
    assert.equal(
      (await admin.patch('/users/00000000-0000-4000-8000-000000000000', { roles: ['hr'] })).body
        .code,
      'USER_NOT_FOUND',
    )
  })

  test('le rôle consultant suit la fiche consultant du compte', async () => {
    const target = await createAs(admin, 'futur@example.com', ['commercial'])

    const missing = await admin.patch(`/users/${target}`, { roles: ['commercial', 'consultant'] })
    assert.equal(missing.body.code, 'VALIDATION_ERROR')

    const added = await admin.patch(`/users/${target}`, {
      roles: ['commercial', 'consultant'],
      first_name: 'Ada',
      last_name: 'Exemple',
    })
    assert.equal(added.status, 200, JSON.stringify(added.body))
    assert.equal(typeof added.body.consultant_id, 'string')
    const {
      rows: [cv],
    } = await database.pool.query('SELECT 1 FROM master_cv WHERE consultant_id = $1', [
      added.body.consultant_id,
    ])
    assert.ok(cv, 'le CV maître est créé avec la fiche')

    const removed = await admin.patch(`/users/${target}`, { roles: ['commercial'] })
    assert.equal(removed.body.code, 'VALIDATION_ERROR')
  })

  test('rôles et état changent ensemble, ou pas du tout', async () => {
    const target = await createAs(admin, 'ensemble@example.com', ['commercial'])
    const both = await admin.patch(`/users/${target}`, { roles: ['manager'], active: false })
    assert.equal(both.status, 200, JSON.stringify(both.body))
    assert.deepEqual(both.body.roles, ['manager'])
    assert.equal(both.body.active, false)

    // A consultant record already uses this e-mail: creating the account's record fails, and the
    // state change of the same request must not be kept either.
    const blocked = await createAs(admin, 'doublon@example.com', ['commercial'])
    await database.pool.query(
      `INSERT INTO consultant (first_name, last_name, email) VALUES ('Fiche', 'Existante', 'doublon@example.com')`,
    )
    const failed = await admin.patch(`/users/${blocked}`, {
      roles: ['commercial', 'consultant'],
      first_name: 'Ada',
      last_name: 'Exemple',
      active: false,
    })
    assert.notEqual(failed.status, 200)
    const {
      rows: [row],
    } = await database.pool.query('SELECT roles::text[], active FROM app_user WHERE id = $1', [
      blocked,
    ])
    assert.deepEqual(row.roles, ['commercial'])
    assert.equal(row.active, true)
  })
})
