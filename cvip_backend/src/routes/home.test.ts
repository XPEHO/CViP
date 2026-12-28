/** Lists read by the home pages and the search: the versions of every consultant and the links locked recently. */
import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAccount,
  insertConsultant,
  shareVersion,
  signIn,
  startTestDatabase,
  startTestServer,
  visit,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
const clients: Record<string, ApiClient> = {}

/** Role of an account of the tests, apart from the consultant. */
const ROLES = ['commercial', 'admin', 'manager', 'hr'] as const

before(async () => {
  database = await startTestDatabase()
  server = await startTestServer()
  for (const role of ROLES) {
    await createAccount(database, `${role}@example.com`, [role])
    clients[role] = await signIn(server.api, `${role}@example.com`)
  }
  const consultantId = await insertConsultant(database, 'consultant@example.com')
  await createAccount(database, 'consultant@example.com', ['consultant'], consultantId)
  clients.consultant = await signIn(server.api, 'consultant@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

/** Entry of the list of the versions. */
interface Listed {
  id: string
  name: string
  status: string
  updated_at: string
  client: { id: string; name: string } | null
  consultant: { id: string; first_name: string; last_name: string }
  gaps: number
}

/** Versions listed to the commercial, by identifier. */
const listed = async () => {
  const res = await clients.commercial!.get('/versions')
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return new Map((res.body as Listed[]).map((version) => [version.id, version]))
}

/** Creates a version for a new consultant; returns the ids. */
const newVersion = async (tag: string) => {
  const consultantId = await insertConsultant(database, `${tag}@example.com`, {
    firstName: 'Camille',
    lastName: `Exemple-${tag}`,
  })
  const res = await clients.commercial!.post(`/consultants/${consultantId}/versions`, {
    name: `Version ${tag}`,
  })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return { consultantId, versionId: res.body.id as string }
}

/** Changes the master CV behind the back of the versions. */
const changeMaster = (consultantId: string) =>
  database.pool.query(
    `UPDATE master_cv SET job_title_fr = 'Testeuse', updated_at = now() WHERE consultant_id = $1`,
    [consultantId],
  )

describe('versions de tous les consultants', () => {
  test('réservées à qui prépare les versions', async () => {
    assert.equal((await server.api.get('/versions')).status, 401)
    for (const role of ['consultant', 'manager', 'hr']) {
      assert.equal((await clients[role]!.get('/versions')).status, 403, role)
    }
    for (const role of ['commercial', 'admin']) {
      assert.equal((await clients[role]!.get('/versions')).status, 200, role)
    }
  })

  test('chaque version donne son consultant et ses écarts, sans son contenu', async () => {
    const { consultantId, versionId } = await newVersion('ecarts')
    assert.equal((await listed()).get(versionId)?.gaps, 0)

    await changeMaster(consultantId)

    const version = (await listed()).get(versionId)!
    assert.deepEqual(Object.keys(version).sort(), [
      'client',
      'consultant',
      'gaps',
      'id',
      'name',
      'status',
      'updated_at',
    ])
    assert.equal(version.gaps, 1)
    assert.equal(version.status, 'draft')
    assert.equal(version.client, null)
    assert.deepEqual(version.consultant, {
      id: consultantId,
      first_name: 'Camille',
      last_name: 'Exemple-ecarts',
    })
  })

  test('une version envoyée ne demande plus rien', async () => {
    const consultantId = await insertConsultant(database, 'envoyee@example.com')
    const { versionId } = await shareVersion(clients.commercial!, consultantId, 'envoyee')
    await changeMaster(consultantId)

    const version = (await listed()).get(versionId)!
    assert.equal(version.status, 'sent')
    assert.equal(version.gaps, 0)
  })

  test('sans comparaison au CV maître pour qui ne montre pas les écarts', async () => {
    const { consultantId, versionId } = await newVersion('sans-ecarts')
    await changeMaster(consultantId)

    const res = await clients.commercial!.get('/versions?gaps=false')

    assert.equal(res.status, 200, JSON.stringify(res.body))
    const version = (res.body as Listed[]).find(({ id }) => id === versionId)!
    const { gaps, ...compared } = (await listed()).get(versionId)!
    assert.equal(gaps, 1)
    assert.deepEqual(version, compared)
    assert.equal((await clients.commercial!.get('/versions?gaps=oui')).status, 400)
  })

  test('sans les versions archivées ni celles d’un consultant désactivé', async () => {
    const archived = await newVersion('archivee')
    const res = await clients.commercial!.patch(`/versions/${archived.versionId}`, {
      status: 'archived',
    })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    const gone = await newVersion('parti')
    await database.pool.query('UPDATE consultant SET active = false WHERE id = $1', [
      gone.consultantId,
    ])

    const ids = await listed()
    assert.equal(ids.has(archived.versionId), false)
    assert.equal(ids.has(gone.versionId), false)
  })
})

/** Link locked, as listed. */
interface Locked {
  recipient_id: string
  recipient_name: string
  client: { id: string; name: string } | null
  locked_at: string
  version: { id: string; name: string; status: string }
  consultant: { id: string; first_name: string; last_name: string }
}

/** Links locked recently, as the administrator reads them. */
const locked = async () => {
  const res = await clients.admin!.get('/shares/locked')
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return res.body as Locked[]
}

/** Shares a new version and enters five wrong passwords on its link from one address. */
const lock = async (tag: string, address: string) => {
  const consultantId = await insertConsultant(database, `${tag}@example.com`)
  const shared = await shareVersion(clients.commercial!, consultantId, tag)
  for (let attempt = 0; attempt < 5; attempt++) {
    await visit(server, shared.path, {
      method: 'POST',
      headers: { 'x-forwarded-for': address },
      body: new URLSearchParams({ password: 'faux' }),
    })
  }
  return shared
}

describe('liens bloqués récemment', () => {
  test('réservés à qui gère les partages', async () => {
    assert.equal((await server.api.get('/shares/locked')).status, 401)
    for (const role of ['consultant', 'manager', 'hr']) {
      assert.equal((await clients[role]!.get('/shares/locked')).status, 403, role)
    }
    assert.equal((await clients.commercial!.get('/shares/locked')).status, 200)
  })

  test('un lien bloqué par cinq mots de passe faux est listé, sans adresse ni secret', async () => {
    const shared = await lock('bloque', '203.0.113.7')

    const found = (await locked()).filter((link) => link.recipient_id === shared.recipientId)

    assert.equal(found.length, 1)
    assert.deepEqual(Object.keys(found[0]!).sort(), [
      'client',
      'consultant',
      'locked_at',
      'recipient_id',
      'recipient_name',
      'version',
    ])
    assert.equal(found[0]!.recipient_name, 'Alex Client')
    assert.equal(found[0]!.version.id, shared.versionId)
    assert.equal(found[0]!.client, null)
  })

  test('un lien bloqué donne le client de sa version, avec son identifiant', async () => {
    const shared = await lock('avec-client', '203.0.113.10')
    const client = await clients.commercial!.post('/clients', { name: 'Banque Gamma' })
    assert.equal(client.status, 201, JSON.stringify(client.body))
    await database.pool.query('UPDATE cv_version SET client_id = $1 WHERE id = $2', [
      client.body.id,
      shared.versionId,
    ])

    const found = (await locked()).find((link) => link.recipient_id === shared.recipientId)

    assert.deepEqual(found!.client, { id: client.body.id, name: 'Banque Gamma' })
  })

  test('plus de 24 heures après, ou une fois l’accès retiré, il ne l’est plus', async () => {
    const old = await lock('ancien', '203.0.113.8')
    await database.pool.query(
      `UPDATE share_attempt SET last_attempt_at = now() - interval '25 hours',
       locked_until = now() - interval '24 hours 45 minutes' WHERE recipient_id = $1`,
      [old.recipientId],
    )
    const cut = await lock('retire', '203.0.113.9')
    const res = await clients.commercial!.post(`/share-recipients/${cut.recipientId}/revoke`)
    assert.equal(res.status, 204, JSON.stringify(res.body))

    const ids = (await locked()).map((link) => link.recipient_id)

    assert.equal(ids.includes(old.recipientId), false)
    assert.equal(ids.includes(cut.recipientId), false)
  })
})
