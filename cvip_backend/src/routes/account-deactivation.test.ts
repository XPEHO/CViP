import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAccount,
  signIn,
  startTestDatabase,
  startTestServer,
  assertUnavailable,
  shareVersion,
  visit,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
let admin: ApiClient
let sales: ApiClient

/** Creates a consultant account through the API; returns the account and consultant ids. */
const createConsultant = async (tag: string) => {
  const res = await admin.post('/users', {
    email: `${tag}@example.com`,
    roles: ['consultant'],
    first_name: 'Camille',
    last_name: tag,
  })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return { userId: res.body.id as string, consultantId: res.body.consultant_id as string }
}

/** Number of shares and of recipients still active on the versions of a consultant. */
const activeCounts = async (consultantId: string) => {
  const { rows } = await database.pool.query<{ links: number; recipients: number }>(
    `SELECT
       (SELECT count(*) FROM share_link l JOIN cv_version v ON v.id = l.version_id
         WHERE v.consultant_id = $1 AND l.revoked_at IS NULL)::int AS links,
       (SELECT count(*) FROM share_recipient r
          JOIN share_link l ON l.id = r.link_id JOIN cv_version v ON v.id = l.version_id
         WHERE v.consultant_id = $1 AND r.revoked_at IS NULL)::int AS recipients`,
    [consultantId],
  )
  return rows[0]
}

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

describe('désactivation d’un consultant', () => {
  test('ses partages actifs sont révoqués, ceux des autres consultants restent ouverts', async () => {
    const leaving = await createConsultant('sortant')
    const staying = await createConsultant('restant')
    const first = await shareVersion(sales, leaving.consultantId, 'sortant-1')
    const second = await shareVersion(sales, leaving.consultantId, 'sortant-2')
    const other = await shareVersion(sales, staying.consultantId, 'restant')
    assert.equal((await visit(server, first.path)).status, 200)
    assert.deepEqual(await activeCounts(leaving.consultantId), { links: 2, recipients: 2 })

    const res = await admin.patch(`/users/${leaving.userId}`, { active: false })
    assert.equal(res.status, 200, JSON.stringify(res.body))

    assert.deepEqual(await activeCounts(leaving.consultantId), { links: 0, recipients: 0 })
    await assertUnavailable(server, first.path)
    await assertUnavailable(server, second.path)
    assert.equal((await visit(server, other.path)).status, 200)
    assert.deepEqual(await activeCounts(staying.consultantId), { links: 1, recipients: 1 })
  })

  test('les révocations déjà posées gardent leur date', async () => {
    const leaving = await createConsultant('deja-revoque')
    const shared = await shareVersion(sales, leaving.consultantId, 'deja-revoque')
    assert.equal((await sales.post(`/share-recipients/${shared.recipientId}/revoke`)).status, 204)
    const before = await database.pool.query<{ revoked_at: Date }>(
      'SELECT revoked_at FROM share_recipient WHERE id = $1',
      [shared.recipientId],
    )

    assert.equal((await admin.patch(`/users/${leaving.userId}`, { active: false })).status, 200)

    const after = await database.pool.query<{ revoked_at: Date }>(
      'SELECT revoked_at FROM share_recipient WHERE id = $1',
      [shared.recipientId],
    )
    assert.deepEqual(after.rows[0], before.rows[0])
  })

  test('un consultant sans version se désactive sans erreur', async () => {
    const leaving = await createConsultant('sans-version')
    assert.equal((await admin.patch(`/users/${leaving.userId}`, { active: false })).status, 200)
    assert.deepEqual(await activeCounts(leaving.consultantId), { links: 0, recipients: 0 })
  })

  test('réactiver le compte ne rouvre pas les liens révoqués', async () => {
    const leaving = await createConsultant('reactive')
    const shared = await shareVersion(sales, leaving.consultantId, 'reactive')
    assert.equal((await admin.patch(`/users/${leaving.userId}`, { active: false })).status, 200)
    assert.equal((await admin.patch(`/users/${leaving.userId}`, { active: true })).status, 200)

    await assertUnavailable(server, shared.path)
    assert.deepEqual(await activeCounts(leaving.consultantId), { links: 0, recipients: 0 })
  })

  test('une autre modification du compte ne touche pas aux partages', async () => {
    const staying = await createConsultant('modifie')
    const shared = await shareVersion(sales, staying.consultantId, 'modifie')

    assert.equal((await admin.patch(`/users/${staying.userId}`, { name: 'Autre Nom' })).status, 200)
    assert.equal((await admin.patch(`/users/${staying.userId}`, { active: true })).status, 200)

    assert.equal((await visit(server, shared.path)).status, 200)
    assert.deepEqual(await activeCounts(staying.consultantId), { links: 1, recipients: 1 })
  })

  test('désactiver un compte sans fiche consultant laisse les partages qu’il a créés', async () => {
    const seller = await createAccount(database, 'commercial-sortant@example.com', ['commercial'])
    const consultant = await createConsultant('partage-par-un-autre')
    const shared = await shareVersion(
      await signIn(server.api, 'commercial-sortant@example.com'),
      consultant.consultantId,
      'partage-par-un-autre',
    )

    assert.equal((await admin.patch(`/users/${seller}`, { active: false })).status, 200)

    assert.equal((await visit(server, shared.path)).status, 200)
  })

  test('la révocation et la désactivation se font dans une seule transaction', async () => {
    const leaving = await createConsultant('rollback')
    const shared = await shareVersion(sales, leaving.consultantId, 'rollback')
    // The account update fails after the shares were revoked: nothing must stay revoked.
    await database.pool.query(`
      CREATE FUNCTION refuse_account_change() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'refus de test'; END $$ LANGUAGE plpgsql`)
    await database.pool.query(`
      CREATE TRIGGER refuse_account_change BEFORE UPDATE ON app_user
      FOR EACH ROW WHEN (OLD.email = 'rollback@example.com')
      EXECUTE FUNCTION refuse_account_change()`)
    try {
      const res = await admin.patch(`/users/${leaving.userId}`, { active: false })
      assert.equal(res.status, 500)
    } finally {
      await database.pool.query('DROP TRIGGER refuse_account_change ON app_user')
      await database.pool.query('DROP FUNCTION refuse_account_change()')
    }

    assert.equal((await visit(server, shared.path)).status, 200)
    assert.deepEqual(await activeCounts(leaving.consultantId), { links: 1, recipients: 1 })
    const { rows } = await database.pool.query<{ active: boolean }>(
      'SELECT active FROM app_user WHERE id = $1',
      [leaving.userId],
    )
    assert.equal(rows[0]?.active, true)
  })
})
