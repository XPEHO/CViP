import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAccount,
  insertConsultant,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

const ROLES = ['consultant', 'commercial', 'manager', 'hr', 'admin'] as const
type Role = (typeof ROLES)[number]

/** An empty master CV on a date it never had: enough to tell whether the rights let the request through. */
const CV_BODY = { content: {}, updated_at: '2026-01-01T00:00:00.000Z' }

let database: TestDatabase
let server: TestServer
let api: ApiClient
const clients = {} as Record<Role, ApiClient>
let ownId = ''
let otherId = ''

before(async () => {
  database = await startTestDatabase()
  ownId = await insertConsultant(database, 'own@example.com')
  otherId = await insertConsultant(database, 'other@example.com')
  for (const role of ROLES) {
    await createAccount(
      database,
      `${role}@example.com`,
      [role],
      role === 'consultant' ? ownId : null,
    )
  }
  server = await startTestServer()
  api = server.api
  for (const role of ROLES) clients[role] = await signIn(api, `${role}@example.com`)
})

after(async () => {
  await server.close()
  await database.stop()
})

/** Roles that may write the referentials. */
const REFERENTIAL_WRITERS: readonly Role[] = ['hr', 'admin']

describe('droits sur les référentiels', () => {
  const PATHS = ['/skills', '/skill-levels', '/sectors', '/certifications']

  test('refusent toute requête sans session', async () => {
    for (const path of PATHS) {
      assert.equal((await api.get(path)).body.code, 'AUTH_REQUIRED', `GET ${path}`)
      assert.equal((await api.post(path, {})).body.code, 'AUTH_REQUIRED', `POST ${path}`)
    }
    assert.equal((await api.get('/skills/suggest?q=a')).body.code, 'AUTH_REQUIRED')
    assert.equal((await api.post('/skills/resolve', { name: 'x' })).body.code, 'AUTH_REQUIRED')
  })

  test('la lecture et l’autocomplétion sont ouvertes à tout utilisateur connecté', async () => {
    for (const role of ROLES) {
      for (const path of PATHS) {
        assert.equal((await clients[role].get(path)).status, 200, `${role} GET ${path}`)
      }
      assert.equal((await clients[role].get('/skills/suggest?q=a')).status, 200, `${role} suggest`)
    }
  })

  test('la saisie libre d’une compétence est ouverte à tout utilisateur connecté', async () => {
    for (const role of ROLES) {
      const res = await clients[role].post('/skills/resolve', { name: `Saisie ${role}` })
      assert.ok([200, 201].includes(res.status), `${role}: ${res.status}`)
    }
  })

  test('l’écriture est réservée aux RH et aux administrateurs', async () => {
    const created = await clients.admin.post('/sectors', { name_fr: 'Secteur cible' })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    const id = created.body.id as string
    for (const role of ROLES) {
      const allowed = REFERENTIAL_WRITERS.includes(role)
      const attempts = [
        await clients[role].post('/sectors', { name_fr: `Secteur ${role}` }),
        await clients[role].patch(`/sectors/${id}`, { name_fr: `Renommé ${role}` }),
        await clients[role].post('/skills', { name: `Compétence ${role}` }),
        await clients[role].put('/skill-levels/order', { ids: [] }),
      ]
      for (const res of attempts) {
        if (allowed) assert.notEqual(res.body?.code, 'FORBIDDEN', `${role} devrait être autorisé`)
        else assert.equal(res.body?.code, 'FORBIDDEN', `${role} devrait être refusé`)
      }
    }
  })

  test('la fusion de doublons est réservée aux RH et aux administrateurs', async () => {
    const [from, into] = await Promise.all(
      ['Doublon A', 'Doublon B'].map((name) => clients.admin.post('/skills', { name })),
    )
    for (const role of ROLES.filter((r) => !REFERENTIAL_WRITERS.includes(r))) {
      const res = await clients[role].post(`/skills/${from.body.id}/merge`, {
        into_id: into.body.id,
      })
      assert.equal(res.body?.code, 'FORBIDDEN', role)
    }
  })
})

describe('droits sur les CV, les versions et les comptes', () => {
  /** Expected HTTP status per role (403 when the role is refused). */
  const expectStatus = async (
    label: string,
    call: (client: ApiClient) => Promise<{ status: number; body?: { code?: string } }>,
    allowed: readonly Role[],
  ) => {
    for (const role of ROLES) {
      const res = await call(clients[role])
      if (allowed.includes(role)) assert.notEqual(res.status, 403, `${label}: ${role} autorisé`)
      else assert.equal(res.body?.code, 'FORBIDDEN', `${label}: ${role} refusé`)
    }
  }

  test('la liste des consultants est réservée aux rôles qui lisent tous les CV', async () => {
    await expectStatus('liste', (c) => c.get('/consultants'), [
      'commercial',
      'manager',
      'hr',
      'admin',
    ])
  })

  test('un consultant ne lit que son propre CV, les autres rôles lisent tous les CV', async () => {
    await expectStatus('CV autre', (c) => c.get(`/consultants/${otherId}/cv`), [
      'commercial',
      'manager',
      'hr',
      'admin',
    ])
    await expectStatus('CV propre', (c) => c.get(`/consultants/${ownId}/cv`), ROLES)
  })

  test('un consultant voit les versions de son CV, pas celles des autres', async () => {
    await expectStatus('versions propres', (c) => c.get(`/consultants/${ownId}/versions`), ROLES)
    await expectStatus('versions autre', (c) => c.get(`/consultants/${otherId}/versions`), [
      'commercial',
      'manager',
      'hr',
      'admin',
    ])
  })

  test('seuls le consultant lui-même et l’administrateur modifient un CV maître', async () => {
    await expectStatus('CV autre', (c) => c.put(`/consultants/${otherId}/cv`, CV_BODY), ['admin'])
    await expectStatus('CV propre', (c) => c.put(`/consultants/${ownId}/cv`, CV_BODY), [
      'consultant',
      'admin',
    ])
  })

  test('seuls les commerciaux et les administrateurs créent une version', async () => {
    await expectStatus(
      'version',
      (c) => c.post(`/consultants/${otherId}/versions`, { name: 'AO test' }),
      ['commercial', 'admin'],
    )
  })

  test('seuls les RH et les administrateurs gèrent les comptes', async () => {
    await expectStatus('comptes', (c) => c.get('/users'), ['hr', 'admin'])
    // Rights are checked by the service, after the body: the request must be valid to reach it.
    let n = 0
    await expectStatus(
      'création de compte',
      (c) =>
        c.post('/users', {
          email: `droits-${++n}@example.com`,
          roles: ['consultant'],
          first_name: 'Test',
          last_name: 'Droits',
        }),
      ['hr', 'admin'],
    )
  })

  test('le consultant voit à qui son CV a été partagé, pas les partages des autres', async () => {
    const own = await clients.commercial.post(`/consultants/${ownId}/versions`, {
      name: 'AO droits',
    })
    assert.equal(own.status, 201, JSON.stringify(own.body))
    const other = await clients.commercial.post(`/consultants/${otherId}/versions`, {
      name: 'AO autre',
    })
    assert.equal(other.status, 201, JSON.stringify(other.body))
    await expectStatus('versions propres', (c) => c.get(`/versions/${own.body.id}`), ROLES)
    await expectStatus('partages propres', (c) => c.get(`/versions/${own.body.id}/shares`), ROLES)
    await expectStatus('partages autre', (c) => c.get(`/versions/${other.body.id}/shares`), [
      'commercial',
      'manager',
      'hr',
      'admin',
    ])
  })

  test('chaque utilisateur reçoit la liste de ses droits', async () => {
    const me = async (role: Role) => (await clients[role].get('/auth/me')).body.capabilities
    assert.deepEqual(await me('consultant'), [])
    assert.deepEqual(await me('commercial'), [
      'readAllCvs',
      'writeVersions',
      'manageClients',
      'manageProjects',
      'readMissions',
    ])
    assert.deepEqual(await me('manager'), ['readAllCvs', 'readMissions'])
    assert.deepEqual(await me('hr'), ['readAllCvs', 'manageAccounts', 'writeReferentials'])
    assert.deepEqual(await me('admin'), [
      'readAllCvs',
      'editAnyMasterCv',
      'writeVersions',
      'manageAccounts',
      'assignRoles',
      'manageClients',
      'manageProjects',
      'readMissions',
      'writeReferentials',
      'manageSettings',
    ])
  })

  test('la session d’un consultant porte le nom de sa fiche', async () => {
    const me = (await clients.consultant.get('/auth/me')).body
    const own = (await clients.consultant.get(`/consultants/${me.consultant_id}/cv`)).body.content
    assert.equal(me.name, `${own.first_name} ${own.last_name}`)
  })

  test('toute route non publique exige une session, même inconnue', async () => {
    assert.equal((await api.get('/inconnue')).body.code, 'AUTH_REQUIRED')
    assert.equal((await api.get('/consultants')).body.code, 'AUTH_REQUIRED')
    assert.equal((await clients.admin.get('/inconnue')).body.code, 'NOT_FOUND')
  })
})

describe('cumul de rôles', () => {
  /** Creates an account holding several roles and returns a signed-in client. */
  const signInWith = async (name: string, roles: Role[], consultantId: string | null = null) => {
    await createAccount(database, `${name}@example.com`, roles, consultantId)
    const client = await signIn(api, `${name}@example.com`)
    assert.deepEqual((await client.get('/auth/me')).body.roles, roles)
    return client
  }

  test('un commercial qui est aussi RH cumule les droits des deux rôles', async () => {
    const client = await signInWith('commercial-rh', ['commercial', 'hr'])
    assert.notEqual(
      (await client.post(`/consultants/${otherId}/versions`, { name: 'Cumul' })).body?.code,
      'FORBIDDEN',
    )
    assert.notEqual(
      (await client.post('/sectors', { name_fr: 'Secteur cumul' })).body?.code,
      'FORBIDDEN',
    )
    assert.equal((await client.get('/users')).status, 200)
    assert.equal((await client.put(`/consultants/${otherId}/cv`, CV_BODY)).body.code, 'FORBIDDEN')
  })

  test('un consultant qui est aussi commercial garde son CV et crée des versions', async () => {
    const mine = await insertConsultant(database, 'cumul@example.com')
    const client = await signInWith('consultant-commercial', ['consultant', 'commercial'], mine)
    assert.notEqual((await client.put(`/consultants/${mine}/cv`, CV_BODY)).body?.code, 'FORBIDDEN')
    assert.notEqual(
      (await client.post(`/consultants/${otherId}/versions`, { name: 'Cumul' })).body?.code,
      'FORBIDDEN',
    )
    assert.equal((await client.get('/users')).body.code, 'FORBIDDEN')
  })

  test('un administrateur crée un compte à plusieurs rôles', async () => {
    const created = await clients.admin.post('/users', {
      email: 'multi@example.com',
      roles: ['hr', 'commercial'],
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    assert.deepEqual(created.body.roles, ['hr', 'commercial'])
    assert.equal(created.body.consultant_id, null)

    const withCv = await clients.admin.post('/users', {
      email: 'multi-cv@example.com',
      roles: ['consultant', 'commercial'],
      first_name: 'Multi',
      last_name: 'Rôles',
    })
    assert.equal(withCv.status, 201, JSON.stringify(withCv.body))
    assert.deepEqual(withCv.body.roles, ['consultant', 'commercial'])
    assert.equal(typeof withCv.body.consultant_id, 'string')
  })

  test('refuse une liste de rôles vide, en double ou inconnue', async () => {
    for (const roles of [[], ['hr', 'hr'], ['comptable'], 'hr']) {
      const res = await clients.admin.post('/users', { email: 'refus@example.com', roles })
      assert.equal(res.status, 400, JSON.stringify(roles))
      assert.equal(res.body.code, 'VALIDATION_ERROR')
    }
  })
})
