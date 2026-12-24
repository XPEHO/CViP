import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_SHARE_RECIPIENTS } from '../services/share.service.ts'
import {
  createAccount,
  insertConsultant,
  signIn,
  startTestDatabase,
  startTestServer,
  visit,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

const DAY_MS = 24 * 60 * 60 * 1000

let database: TestDatabase
let server: TestServer
let sales: ApiClient
let admin: ApiClient

/** Link issued to a recipient. */
interface Link {
  id: string
  path: string
  password: string
}

/** Creates a version of a new consultant (for a client, if named) and shares it with one recipient. */
const share = async (tag: string, options: { client?: string; allow_download?: boolean } = {}) => {
  const consultantId = await insertConsultant(database, `${tag}@example.com`, {
    firstName: 'Camille',
    lastName: `Exemple-${tag}`,
  })
  let clientId: string | null = null
  if (options.client) {
    const { rows } = await database.pool.query<{ id: string }>(
      `INSERT INTO client (name, owner_id)
       SELECT $1, id FROM app_user WHERE email = 'commercial@example.com' RETURNING id`,
      [options.client],
    )
    clientId = rows[0]!.id
  }
  const version = await sales.post(`/consultants/${consultantId}/versions`, {
    name: `Version ${tag}`,
    client_id: clientId,
  })
  assert.equal(version.status, 201, JSON.stringify(version.body))
  const versionId = version.body.id as string
  const issued = await sales.post(`/versions/${versionId}/shares`, {
    recipients: [{ name: 'Alex Client', email: `alex-${tag}@client.example` }],
    allow_download: options.allow_download ?? false,
  })
  assert.equal(issued.status, 201, JSON.stringify(issued.body))
  const [stored] = (await sales.get(`/versions/${versionId}/shares`)).body
  return {
    consultantId,
    versionId,
    shareId: stored.id as string,
    expiresAt: new Date(stored.expires_at as string),
    link: issued.body.recipients[0] as Link,
  }
}

/** Shares of the list matching the query string. */
const list = async (client: ApiClient, query = '') => {
  const res = await client.get(`/shares${query}`)
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return res.body as {
    items: {
      id: string
      version: { id: string; name: string; status: string }
      consultant: { id: string; first_name: string; last_name: string }
      client: { id: string; name: string } | null
      recipients: { id: string; name: string; views: number }[]
    }[]
    total: number
  }
}

/** Moves the end of a share, past or future, directly in the database. */
const setExpiry = (shareId: string, at: Date) =>
  database.pool.query('UPDATE share_link SET expires_at = $2 WHERE id = $1', [shareId, at])

/** Sends the access request form of a personal link. */
const askAccess = (path: string, values: Record<string, string>) =>
  visit(server, `${path}/access-request`, {
    method: 'POST',
    body: new URLSearchParams(values),
  })

/** Asks for an access to the link as `name`, and returns the pending request. */
const request = async (path: string, tag: string) => {
  const email = `emma-${tag}@client.example`
  const res = await askAccess(path, { name: 'Emma Cliente', email, company: 'Banque Fictive' })
  assert.equal(res.status, 303)
  const pending = (await sales.get('/access-requests')).body as { id: string; email: string }[]
  const found = pending.find((r) => r.email === email)
  assert.ok(found, 'demande absente de la liste')
  return found
}

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'commercial@example.com', ['commercial'])
  await createAccount(database, 'manager@example.com', ['manager'])
  server = await startTestServer()
  admin = await signIn(server.api, 'admin@example.com')
  sales = await signIn(server.api, 'commercial@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('liste des partages', () => {
  test('donne la version, le consultant, le client et les destinataires de chaque partage', async () => {
    const shared = await share('liste', { client: 'Enseigne Liste' })
    const { items, total } = await list(sales, '?q=enseigne%20liste')
    assert.equal(total, 1)
    assert.equal(items[0]?.id, shared.shareId)
    assert.deepEqual(items[0].version, {
      id: shared.versionId,
      name: 'Version liste',
      status: 'sent',
    })
    assert.equal(items[0].consultant.id, shared.consultantId)
    assert.equal(items[0].client?.name, 'Enseigne Liste')
    assert.equal(items[0].recipients[0]?.name, 'Alex Client')
  })

  test('se limite aux partages d’un client', async () => {
    const shared = await share('par-client', { client: 'Banque Filtre' })
    await share('autre-client', { client: 'Banque Ailleurs' })
    const [own] = (await list(sales, '?q=banque%20filtre')).items
    assert.ok(own?.client)
    const { items, total } = await list(sales, `?client_id=${own.client.id}`)
    assert.equal(total, 1)
    assert.equal(items[0]?.id, shared.shareId)
    assert.equal((await sales.get('/shares?client_id=abc')).status, 400)
  })

  test('se cherche par consultant, version, client ou destinataire, caractères spéciaux pris au mot', async () => {
    const shared = await share('cherche', { client: 'Banque Cherche' })
    for (const q of ['camille exemple-cherche', 'VERSION CHERCHE', 'banque ch', 'alex-cherche@']) {
      const { items } = await list(sales, `?q=${encodeURIComponent(q)}`)
      assert.deepEqual(
        items.map((s) => s.id),
        [shared.shareId],
        q,
      )
    }
    assert.equal((await list(sales, '?q=%25%25')).total, 0)
  })

  test('laisse de côté les partages terminés, sauf demande', async () => {
    const expired = await share('termine')
    await setExpiry(expired.shareId, new Date(Date.now() - 1000))
    const cut = await share('termine-coupe')
    assert.equal((await sales.post(`/shares/${cut.shareId}/revoke`)).status, 204)
    assert.equal((await list(sales, '?q=termine')).total, 0)
    assert.equal((await list(sales, '?q=termine&include_ended=true')).total, 2)
  })

  test('se lit par pages, les plus récents d’abord', async () => {
    const first = await share('pages-un')
    const second = await share('pages-deux')
    const page = await list(sales, '?q=pages-&limit=1')
    assert.equal(page.total, 2)
    assert.equal(page.items[0]?.id, second.shareId)
    assert.equal((await list(sales, '?q=pages-&limit=1&offset=1')).items[0]?.id, first.shareId)
  })

  test('un consultant n’y trouve que les partages de son CV', async () => {
    const own = await share('sien')
    const other = await share('autrui')
    await createAccount(database, 'consultant@example.com', ['consultant'], own.consultantId)
    const consultant = await signIn(server.api, 'consultant@example.com')
    assert.deepEqual(
      (await list(consultant)).items.map((s) => s.id),
      [own.shareId],
    )
    const refused = await consultant.get(`/shares?consultant_id=${other.consultantId}`)
    assert.equal(refused.body.code, 'FORBIDDEN')
    assert.equal((await list(sales, `?consultant_id=${other.consultantId}`)).total, 1)
  })
})

describe('prolonger un partage', () => {
  test('la date change, le lien et le mot de passe restent les mêmes', async () => {
    const shared = await share('prolonge')
    const end = new Date(shared.expiresAt.getTime() + 15 * DAY_MS)
    const res = await sales.patch(`/shares/${shared.shareId}`, { expires_at: end.toISOString() })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.equal(res.body.expires_at, end.toISOString())
    assert.equal((await visit(server, shared.link.path)).status, 200)
    // Undoing the extension gives the former date back.
    const undone = await sales.patch(`/shares/${shared.shareId}`, {
      expires_at: shared.expiresAt.toISOString(),
    })
    assert.equal(undone.body.expires_at, shared.expiresAt.toISOString())
  })

  test('la fin reste entre maintenant et dans 90 jours', async () => {
    const shared = await share('bornes')
    for (const at of [Date.now() - DAY_MS, Date.now() + 91 * DAY_MS]) {
      const res = await sales.patch(`/shares/${shared.shareId}`, {
        expires_at: new Date(at).toISOString(),
      })
      assert.equal(res.body.code, 'VALIDATION_ERROR')
    }
    for (const body of [{}, { expires_at: 'demain' }, { expires_at: null }]) {
      assert.equal(
        (await sales.patch(`/shares/${shared.shareId}`, body)).body.code,
        'VALIDATION_ERROR',
      )
    }
  })

  test('un partage terminé ne se prolonge pas', async () => {
    const body = { expires_at: new Date(Date.now() + 5 * DAY_MS).toISOString() }
    const expired = await share('prolonge-expire')
    await setExpiry(expired.shareId, new Date(Date.now() - 1000))
    const cut = await share('prolonge-coupe')
    await sales.post(`/shares/${cut.shareId}/revoke`)
    for (const { shareId } of [expired, cut]) {
      const res = await sales.patch(`/shares/${shareId}`, body)
      assert.equal(res.status, 409)
      assert.equal(res.body.code, 'SHARE_ENDED')
    }
    const unknown = await sales.patch(`/shares/${crypto.randomUUID()}`, body)
    assert.equal(unknown.body.code, 'SHARE_NOT_FOUND')
  })
})

describe('ajouter un destinataire', () => {
  test('il reçoit son lien et son mot de passe, jusqu’à la même date que les autres', async () => {
    const shared = await share('ajout')
    const res = await sales.post(`/shares/${shared.shareId}/recipients`, {
      recipients: [{ name: 'Sam Client', email: 'sam-ajout@client.example' }],
    })
    assert.equal(res.status, 201, JSON.stringify(res.body))
    assert.equal(res.body.expires_at, shared.expiresAt.toISOString())
    assert.equal((await visit(server, res.body.recipients[0].path)).status, 200)
    const { items } = await list(sales, '?q=version%20ajout')
    assert.deepEqual(
      items[0]?.recipients.map((r) => r.name),
      ['Alex Client', 'Sam Client'],
    )
  })

  test(`un partage garde au plus ${MAX_SHARE_RECIPIENTS} destinataires actifs`, async () => {
    const shared = await share('plein')
    const recipients = Array.from({ length: MAX_SHARE_RECIPIENTS }, (_, i) => ({
      name: `Client ${i}`,
      email: `plein-${i}@client.example`,
    }))
    const full = await sales.post(`/shares/${shared.shareId}/recipients`, { recipients })
    assert.equal(full.status, 409)
    assert.equal(full.body.code, 'SHARE_FULL')
    await sales.post(`/share-recipients/${shared.link.id}/revoke`)
    const fits = await sales.post(`/shares/${shared.shareId}/recipients`, { recipients })
    assert.equal(fits.status, 201, JSON.stringify(fits.body))
  })

  test('refusé sur un partage terminé', async () => {
    const shared = await share('ajout-termine')
    await sales.post(`/shares/${shared.shareId}/revoke`)
    const res = await sales.post(`/shares/${shared.shareId}/recipients`, {
      recipients: [{ name: 'Sam Client', email: 'sam@client.example' }],
    })
    assert.equal(res.body.code, 'SHARE_ENDED')
  })
})

describe('demandes d’accès', () => {
  test('le formulaire du lien crée une demande, sans mot de passe', async () => {
    const shared = await share('demande', { client: 'Banque Demande' })
    const form = await visit(server, `${shared.link.path}/access-request`)
    assert.equal(form.status, 200)
    assert.match(await form.text(), /Demander un accès/)
    const pending = await request(shared.link.path, 'demande')
    const { created_at: createdAt } = pending as unknown as { created_at: string }
    assert.ok(Date.now() - new Date(createdAt).getTime() < 60_000)
    assert.deepEqual(pending, {
      id: pending.id,
      created_at: createdAt,
      name: 'Emma Cliente',
      email: 'emma-demande@client.example',
      company: 'Banque Fictive',
      asked_from: 'Alex Client',
      shared_by: 'commercial@example.com',
      version: { id: shared.versionId, name: 'Version demande', status: 'sent' },
      consultant: {
        id: shared.consultantId,
        first_name: 'Camille',
        last_name: 'Exemple-demande',
      },
      share: { id: shared.shareId, expires_at: shared.expiresAt.toISOString(), ended: false },
    })
  })

  test('une saisie invalide revient au formulaire, avec ce qui était tapé', async () => {
    const shared = await share('invalide')
    const res = await askAccess(shared.link.path, {
      name: '<b>Emma</b>',
      email: 'pas un e-mail',
      company: '',
    })
    assert.equal(res.status, 400)
    const html = await res.text()
    assert.match(html, /&lt;b&gt;Emma&lt;\/b&gt;/)
    assert.match(html, /e-mail valide/)
    assert.match(html, /société/i)
  })

  test('la même personne ne crée qu’une demande, et un lien en garde au plus cinq en attente', async () => {
    const shared = await share('plafond')
    /** Pending requests on this share. */
    const count = async () =>
      ((await sales.get('/access-requests')).body as { share: { id: string } }[]).filter(
        (r) => r.share.id === shared.shareId,
      ).length
    await request(shared.link.path, 'plafond')
    await request(shared.link.path, 'plafond')
    assert.equal(await count(), 1)
    for (let i = 0; i < 6; i++) {
      await askAccess(shared.link.path, {
        name: 'Autre',
        email: `plafond-${i}@client.example`,
        company: 'Banque Fictive',
      })
    }
    assert.equal(await count(), 5)
  })

  test('un lien expiré la propose encore, un lien retiré ou inconnu non', async () => {
    const expired = await share('demande-expire')
    await setExpiry(expired.shareId, new Date(Date.now() - 1000))
    const gone = await visit(server, expired.link.path)
    assert.equal(gone.status, 404)
    assert.match(await gone.text(), /access-request/)
    await request(expired.link.path, 'demande-expire')

    const cut = await share('demande-coupe')
    await sales.post(`/shares/${cut.shareId}/revoke`)
    for (const path of [cut.link.path, `/p/${'a'.repeat(43)}`]) {
      assert.doesNotMatch(await (await visit(server, path)).text(), /access-request/)
      assert.equal((await visit(server, `${path}/access-request`)).status, 404)
      const refused = await askAccess(path, { name: 'A', email: 'a@b.example', company: 'C' })
      assert.equal(refused.status, 404)
    }
  })

  test('acceptée jusqu’à la même date, elle ajoute un destinataire au partage', async () => {
    const shared = await share('accepte')
    const { id } = await request(shared.link.path, 'accepte')
    const res = await sales.post(`/access-requests/${id}/accept`, {})
    assert.equal(res.status, 201, JSON.stringify(res.body))
    assert.equal(res.body.expires_at, shared.expiresAt.toISOString())
    assert.equal(res.body.recipients[0].email, 'emma-accepte@client.example')
    assert.equal((await visit(server, res.body.recipients[0].path)).status, 200)
    assert.equal((await list(sales, '?q=emma-accepte')).items[0]?.id, shared.shareId)
    const again = await sales.post(`/access-requests/${id}/accept`, {})
    assert.equal(again.body.code, 'ACCESS_REQUEST_NOT_FOUND')
  })

  test('acceptée pour une durée, elle ouvre un partage à elle, même après expiration', async () => {
    const shared = await share('accepte-duree', { allow_download: true })
    const { id } = await request(shared.link.path, 'accepte-duree')
    await setExpiry(shared.shareId, new Date(Date.now() - 1000))
    const same = await sales.post(`/access-requests/${id}/accept`, {})
    assert.equal(same.body.code, 'SHARE_ENDED')
    const res = await sales.post(`/access-requests/${id}/accept`, { expires_in_days: 7 })
    assert.equal(res.status, 201, JSON.stringify(res.body))
    assert.equal(res.body.allow_download, true)
    const { items } = await list(sales, '?q=emma-accepte-duree')
    assert.equal(items.length, 1)
    assert.notEqual(items[0]?.id, shared.shareId)
  })

  test('refusée, elle garde la décision mais plus rien de la personne', async () => {
    const shared = await share('refuse')
    const { id } = await request(shared.link.path, 'refuse')
    assert.equal((await sales.post(`/access-requests/${id}/refuse`)).status, 204)
    const { rows } = await database.pool.query(
      `SELECT status, name, email, company, decided_at IS NOT NULL AS dated,
              decided_by IS NOT NULL AS signed FROM access_request WHERE id = $1`,
      [id],
    )
    assert.deepEqual(rows, [
      { status: 'refused', name: null, email: null, company: null, dated: true, signed: true },
    ])
    assert.equal(
      (await sales.post(`/access-requests/${id}/refuse`)).body.code,
      'ACCESS_REQUEST_NOT_FOUND',
    )
  })

  /** What the database keeps of a request. */
  const kept = async (id: string) =>
    (
      await database.pool.query(
        `SELECT q.status, q.name, q.email, q.company, u.email AS decided_by
         FROM access_request q LEFT JOIN app_user u ON u.id = q.decided_by WHERE q.id = $1`,
        [id],
      )
    ).rows[0]
  /** A request refused by this account, its author erased. */
  const refusedBy = (decided_by: string) => ({
    status: 'refused',
    name: null,
    email: null,
    company: null,
    decided_by,
  })

  test('couper un accès refuse les demandes faites depuis lui, pas celles des autres', async () => {
    const shared = await share('coupe-un')
    const added = await sales.post(`/shares/${shared.shareId}/recipients`, {
      recipients: [{ name: 'Sam Client', email: 'sam@client.example' }],
    })
    const { id } = await request(shared.link.path, 'coupe-un')
    const other = await request(added.body.recipients[0].path, 'coupe-autre')
    assert.equal((await sales.post(`/share-recipients/${shared.link.id}/revoke`)).status, 204)
    assert.deepEqual(await kept(id), refusedBy('commercial@example.com'))
    assert.equal(
      (await sales.post(`/access-requests/${id}/accept`, {})).body.code,
      'ACCESS_REQUEST_NOT_FOUND',
    )
    assert.equal((await kept(other.id)).status, 'pending')

    assert.equal((await sales.post(`/shares/${shared.shareId}/revoke`)).status, 204)
    assert.deepEqual(await kept(other.id), refusedBy('commercial@example.com'))
  })

  test('archiver la version ou désactiver le consultant refuse les demandes, même d’un partage expiré', async () => {
    const archived = await share('archivee')
    const first = await request(archived.link.path, 'archivee')
    await setExpiry(archived.shareId, new Date(Date.now() - 1000))
    await sales.patch(`/versions/${archived.versionId}`, { status: 'archived' })
    assert.deepEqual(await kept(first.id), refusedBy('commercial@example.com'))

    const leaving = await share('desactive')
    const second = await request(leaving.link.path, 'desactive')
    const userId = await createAccount(
      database,
      'desactive@example.com',
      ['consultant'],
      leaving.consultantId,
    )
    assert.equal((await admin.patch(`/users/${userId}`, { active: false })).status, 200)
    assert.deepEqual(await kept(second.id), refusedBy('admin@example.com'))
  })
})

describe('droits sur les partages', () => {
  test('les managers lisent les partages ; seuls les commerciaux et administrateurs les gèrent', async () => {
    const shared = await share('droits')
    const { id } = await request(shared.link.path, 'droits')
    const manager = await signIn(server.api, 'manager@example.com')
    assert.equal((await list(manager, '?q=version%20droits')).total, 1)
    for (const res of [
      await manager.patch(`/shares/${shared.shareId}`, {
        expires_at: new Date(Date.now() + DAY_MS).toISOString(),
      }),
      await manager.post(`/shares/${shared.shareId}/recipients`, {
        recipients: [{ name: 'Sam Client', email: 'sam@client.example' }],
      }),
      await manager.get('/access-requests'),
      await manager.post(`/access-requests/${id}/accept`, {}),
      await manager.post(`/access-requests/${id}/refuse`),
    ]) {
      assert.equal(res.body.code, 'FORBIDDEN')
    }
    assert.equal((await admin.post(`/access-requests/${id}/accept`, {})).status, 201)
  })

  test('les partages d’un consultant désactivé ne changent plus', async () => {
    const shared = await share('inactif')
    const { id } = await request(shared.link.path, 'inactif')
    await database.pool.query('UPDATE consultant SET active = false WHERE id = $1', [
      shared.consultantId,
    ])
    for (const res of [
      await sales.patch(`/shares/${shared.shareId}`, {
        expires_at: new Date(Date.now() + DAY_MS).toISOString(),
      }),
      await sales.post(`/shares/${shared.shareId}/recipients`, {
        recipients: [{ name: 'Sam Client', email: 'sam@client.example' }],
      }),
      await sales.post(`/access-requests/${id}/accept`, {}),
    ]) {
      assert.equal(res.body.code, 'CONSULTANT_INACTIVE')
    }
  })
})
