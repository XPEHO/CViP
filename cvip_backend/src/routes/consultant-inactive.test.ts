import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  assertUnavailable,
  createAccount,
  insertConsultant,
  putCv,
  migrate,
  migrateBefore,
  shareVersion,
  signIn,
  startTestDatabase,
  startTestServer,
  visit,
} from '../test-utils/integration.ts'
import { VersionNotFoundError } from '../services/cv.errors.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
let admin: ApiClient
let hr: ApiClient
let sales: ApiClient
let manager: ApiClient

/** Creates a consultant with their account; returns the ids. */
const createConsultant = async (tag: string) => {
  const consultantId = await insertConsultant(database, `${tag}@example.com`, {
    firstName: 'Camille',
    lastName: tag,
  })
  const userId = await createAccount(database, `${tag}@example.com`, ['consultant'], consultantId)
  return { consultantId, userId }
}

/** Identifiers of the consultants a client lists, with `include_inactive` when asked. */
const listed = async (client: ApiClient, includeInactive = false) => {
  const res = await client.get(`/consultants${includeInactive ? '?include_inactive=true' : ''}`)
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return res.body as { id: string; active: boolean }[]
}

/** Deactivates (or reactivates) an account as the administrator. */
const setActive = async (userId: string, active: boolean) => {
  const res = await admin.patch(`/users/${userId}`, { active })
  assert.equal(res.status, 200, JSON.stringify(res.body))
}

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'hr@example.com', ['hr'])
  await createAccount(database, 'commercial@example.com', ['commercial'])
  await createAccount(database, 'manager@example.com', ['manager'])
  server = await startTestServer()
  admin = await signIn(server.api, 'admin@example.com')
  hr = await signIn(server.api, 'hr@example.com')
  sales = await signIn(server.api, 'commercial@example.com')
  manager = await signIn(server.api, 'manager@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('liste des consultants désactivés', () => {
  test('un consultant désactivé quitte la liste par défaut, les RH et l’administrateur le retrouvent', async () => {
    const leaving = await createConsultant('liste-sortant')
    const staying = await createConsultant('liste-restant')
    await setActive(leaving.userId, false)

    for (const client of [sales, manager, hr, admin]) {
      const ids = (await listed(client)).map((c) => c.id)
      assert.ok(ids.includes(staying.consultantId))
      assert.ok(!ids.includes(leaving.consultantId))
    }
    for (const client of [hr, admin]) {
      const all = await listed(client, true)
      assert.equal(all.find((c) => c.id === leaving.consultantId)?.active, false)
      assert.equal(all.find((c) => c.id === staying.consultantId)?.active, true)
    }
  })

  test('le filtre des désactivés est refusé aux commerciaux et aux managers', async () => {
    for (const client of [sales, manager]) {
      const res = await client.get('/consultants?include_inactive=true')
      assert.equal(res.status, 403)
      assert.equal(res.body.code, 'FORBIDDEN')
    }
    assert.equal((await hr.get('/consultants?include_inactive=oui')).status, 400)
  })

  test('la recherche respecte le filtre', async () => {
    const leaving = await createConsultant('Recherche-sortant')
    await setActive(leaving.userId, false)
    const find = async (client: ApiClient, extra = '') =>
      ((await client.get(`/consultants?q=Recherche-sortant${extra}`)).body as unknown[]).length
    assert.equal(await find(sales), 0)
    assert.equal(await find(hr, '&include_inactive=true'), 1)
  })
})

describe('versions d’un consultant désactivé', () => {
  test('elles ne se créent, ne se modifient, ne se dupliquent ni ne se partagent plus, mais se lisent', async () => {
    const leaving = await createConsultant('versions-sortant')
    const shared = await shareVersion(sales, leaving.consultantId, 'versions-sortant')
    const draft = await sales.post(`/consultants/${leaving.consultantId}/versions`, {
      name: 'Brouillon',
    })
    assert.equal(draft.status, 201)
    await setActive(leaving.userId, false)

    const refused = [
      await sales.post(`/consultants/${leaving.consultantId}/versions`, { name: 'Nouvelle' }),
      await sales.patch(`/versions/${shared.versionId}`, { name: 'Autre nom' }),
      await sales.patch(`/versions/${shared.versionId}`, { status: 'archived' }),
      // A sent version also refuses this change: the deactivation is the first reason given.
      await sales.patch(`/versions/${shared.versionId}`, { status: 'draft' }),
      await sales.post(`/versions/${shared.versionId}/duplicate`),
      await sales.post(`/versions/${draft.body.id}/resync`, { take: [] }),
      await sales.delete(`/versions/${shared.versionId}`),
      await sales.post(`/versions/${shared.versionId}/shares`, {
        recipients: [{ name: 'Bob Client', email: 'bob@client.example' }],
      }),
    ]
    for (const res of refused) {
      assert.equal(res.status, 409, JSON.stringify(res.body))
      assert.equal(res.body.code, 'CONSULTANT_INACTIVE')
    }

    for (const client of [sales, hr, admin]) {
      assert.equal((await client.get(`/versions/${shared.versionId}`)).status, 200)
      const versions = await client.get(`/consultants/${leaving.consultantId}/versions`)
      assert.equal(versions.status, 200)
      assert.equal((versions.body as unknown[]).length, 2)
    }
    assert.equal((await sales.get(`/versions/${shared.versionId}/preview`)).status, 200)
  })

  test('la version et le CV maître disent si le consultant est désactivé', async () => {
    const leaving = await createConsultant('etat-sortant')
    const shared = await shareVersion(sales, leaving.consultantId, 'etat-sortant')
    const flags = async () => {
      const version = await sales.get(`/versions/${shared.versionId}`)
      const cv = await sales.get(`/consultants/${leaving.consultantId}/cv`)
      assert.equal(version.status, 200)
      assert.equal(cv.status, 200)
      return [version.body.consultant_active, cv.body.consultant_active]
    }

    assert.deepEqual(await flags(), [true, true])
    await setActive(leaving.userId, false)
    assert.deepEqual(await flags(), [false, false])
    await setActive(leaving.userId, true)
    assert.deepEqual(await flags(), [true, true])
  })

  test('partager une version disparue est refusé comme version introuvable', async () => {
    const { AppDataSource } = await import('../db/data-source.ts')
    const { createShareRepository } = await import('../repositories/share.repository.ts')
    await assert.rejects(
      createShareRepository(AppDataSource).create(
        { versionId: randomUUID(), expiresAt: new Date(), allowDownload: false, createdBy: null },
        [],
        () => undefined,
      ),
      VersionNotFoundError,
    )
  })

  test('le CV maître reste modifiable par un administrateur', async () => {
    const leaving = await createConsultant('maitre-sortant')
    await setActive(leaving.userId, false)
    const cv = await admin.get(`/consultants/${leaving.consultantId}/cv`)
    assert.equal(cv.status, 200)
    const saved = await putCv(admin, `/consultants/${leaving.consultantId}/cv`, {
      content: cv.body.content,
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))
  })

  test('réactiver le compte réactive la fiche et rouvre l’écriture, pas les liens révoqués', async () => {
    const returning = await createConsultant('retour')
    const shared = await shareVersion(sales, returning.consultantId, 'retour')
    await setActive(returning.userId, false)
    await setActive(returning.userId, true)

    assert.ok((await listed(sales)).some((c) => c.id === returning.consultantId))
    assert.equal(
      (await sales.patch(`/versions/${shared.versionId}`, { name: 'Autre nom' })).status,
      200,
    )
    assert.equal((await sales.post(`/versions/${shared.versionId}/duplicate`)).status, 201)
    await assertUnavailable(server, shared.path)
  })

  test('l’état du consultant est relu sous verrou : une désactivation en cours refuse l’écriture', async () => {
    const leaving = await createConsultant('verrou')
    const shared = await shareVersion(sales, leaving.consultantId, 'verrou')
    const other = await shareVersion(sales, leaving.consultantId, 'verrou-bis')
    const holder = await database.pool.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('UPDATE consultant SET active = false WHERE id = $1', [
        leaving.consultantId,
      ])
      // Both requests wait for the row lock of the consultant, then read it as deactivated.
      const writes = Promise.all([
        sales.patch(`/versions/${shared.versionId}`, { name: 'Autre nom' }),
        sales.post(`/versions/${other.versionId}/shares`, {
          recipients: [{ name: 'Bob Client', email: 'bob@client.example' }],
        }),
      ])
      await new Promise((resolve) => setTimeout(resolve, 400))
      await holder.query('COMMIT')
      for (const res of await writes) {
        assert.equal(res.status, 409, JSON.stringify(res.body))
        assert.equal(res.body.code, 'CONSULTANT_INACTIVE')
      }
    } finally {
      holder.release()
    }
  })
})

describe('désactivation du compte', () => {
  test('la fiche et le compte changent ensemble : un échec ne laisse rien désactivé', async () => {
    const leaving = await createConsultant('rollback-fiche')
    const shared = await shareVersion(sales, leaving.consultantId, 'rollback-fiche')
    await database.pool.query(`
      CREATE FUNCTION refuse_user_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'refus de test'; END $$ LANGUAGE plpgsql`)
    await database.pool.query(`
      CREATE TRIGGER refuse_user_change BEFORE UPDATE ON app_user
      FOR EACH ROW WHEN (OLD.email = 'rollback-fiche@example.com')
      EXECUTE FUNCTION refuse_user_change()`)
    try {
      assert.equal((await admin.patch(`/users/${leaving.userId}`, { active: false })).status, 500)
    } finally {
      await database.pool.query('DROP TRIGGER refuse_user_change ON app_user')
      await database.pool.query('DROP FUNCTION refuse_user_change()')
    }

    const { rows } = await database.pool.query<{ active: boolean }>(
      'SELECT active FROM consultant WHERE id = $1',
      [leaving.consultantId],
    )
    assert.equal(rows[0]?.active, true)
    assert.equal((await visit(server, shared.path)).status, 200)
  })

  test('une fiche créée pour un compte désactivé naît désactivée', async () => {
    const userId = await createAccount(database, 'ancien-rh@example.com', ['hr'])
    await setActive(userId, false)
    const res = await admin.patch(`/users/${userId}`, {
      roles: ['consultant'],
      first_name: 'Camille',
      last_name: 'Ancienne',
    })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    const { rows } = await database.pool.query<{ active: boolean }>(
      'SELECT c.active FROM consultant c JOIN app_user u ON u.consultant_id = c.id WHERE u.id = $1',
      [userId],
    )
    assert.equal(rows[0]?.active, false)
  })

  test('désactiver un compte qui n’est pas consultant ne touche à aucune fiche', async () => {
    const spare = await createConsultant('autre-fiche')
    const seller = await createAccount(database, 'vendeur-sortant@example.com', ['commercial'])
    await setActive(seller, false)
    assert.ok((await listed(sales)).some((c) => c.id === spare.consultantId))
  })
})

describe('comptes désactivés avant la règle (migration de rattrapage)', () => {
  test('leur fiche est désactivée et leurs partages révoqués, ceux des comptes actifs restent', async () => {
    const departed = await createConsultant('rattrapage-parti')
    const present = await createConsultant('rattrapage-present')
    const old = await shareVersion(sales, departed.consultantId, 'rattrapage-parti')
    const kept = await shareVersion(sales, present.consultantId, 'rattrapage-present')
    // The state left by the previous version: the account is disabled, the record and the links are not.
    await database.pool.query('UPDATE app_user SET active = false WHERE id = $1', [departed.userId])
    // The migration is replayed over the state left by the previous version of the application.
    await migrateBefore(database.url, '1797300000000_inactive-consultants')
    await migrate(database.url, 'up')

    const active = async (id: string) =>
      (
        await database.pool.query<{ active: boolean }>(
          'SELECT active FROM consultant WHERE id = $1',
          [id],
        )
      ).rows[0]?.active
    assert.equal(await active(departed.consultantId), false)
    assert.equal(await active(present.consultantId), true)
    await assertUnavailable(server, old.path)
    assert.equal((await visit(server, kept.path)).status, 200)
    const { rows } = await database.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM share_recipient r
         JOIN share_link l ON l.id = r.link_id JOIN cv_version v ON v.id = l.version_id
        WHERE v.consultant_id = $1 AND r.revoked_at IS NULL`,
      [departed.consultantId],
    )
    assert.equal(rows[0]?.n, 0)
  })
})
