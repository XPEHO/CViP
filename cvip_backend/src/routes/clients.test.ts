import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { USER_ROLES } from '../entities/roles.ts'
import type { UserRole } from '../entities/roles.ts'
import {
  createAccount,
  insertConsultant,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

type Role = UserRole

/** Roles that manage the clients. */
const CLIENT_MANAGERS: readonly Role[] = ['commercial', 'admin']

let database: TestDatabase
let server: TestServer
let api: ApiClient
const users = {} as Record<Role, ApiClient>
/** A second commercial, to tell « mes clients » apart. */
let other: ApiClient
let counter = 0

before(async () => {
  database = await startTestDatabase()
  const consultantId = await insertConsultant(database, 'fiche@example.com')
  for (const role of USER_ROLES) {
    await createAccount(
      database,
      `${role}@example.com`,
      [role],
      role === 'consultant' ? consultantId : null,
    )
  }
  await createAccount(database, 'autre-commercial@example.com', ['commercial'])
  server = await startTestServer()
  api = server.api
  for (const role of USER_ROLES) users[role] = await signIn(api, `${role}@example.com`)
  other = await signIn(api, 'autre-commercial@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

/** Name and SIRET not used by any other test of the file. */
const unique = (label: string) => {
  counter += 1
  return { name: `${label} ${counter} SA`, siret: String(10_000_000_000_000 + counter) }
}

/** Creates a client as the commercial and returns its JSON. */
const createClient = async (
  client: ApiClient,
  body: Record<string, unknown> = {},
): Promise<Record<string, unknown> & { id: string }> => {
  const res = await client.post('/clients', { name: unique('Client').name, ...body })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body
}

describe('droits sur les clients', () => {
  test('toute requête sans session est refusée', async () => {
    assert.equal((await api.get('/clients')).body.code, 'AUTH_REQUIRED')
    assert.equal((await api.post('/clients', { name: 'X' })).body.code, 'AUTH_REQUIRED')
  })

  test('seuls les commerciaux et les administrateurs gèrent les clients', async () => {
    const { id } = await createClient(users.commercial)
    const contactPath = `/clients/${id}/contacts`
    for (const role of USER_ROLES) {
      const allowed = CLIENT_MANAGERS.includes(role)
      const attempts = [
        await users[role].get('/clients'),
        await users[role].get('/clients/owners'),
        await users[role].get(`/clients/${id}`),
        await users[role].post('/clients', { name: `Client de ${role}` }),
        await users[role].patch(`/clients/${id}`, { city: 'Lille' }),
        await users[role].post(`/clients/${id}/archive`),
        await users[role].post(`/clients/${id}/restore`),
        await users[role].post(contactPath, { name: `Contact de ${role}` }),
        await users[role].patch(`${contactPath}/${randomUUID()}`, { phone: null }),
        await users[role].delete(`${contactPath}/${randomUUID()}`),
      ]
      for (const res of attempts) {
        if (allowed) assert.notEqual(res.body?.code, 'FORBIDDEN', `${role} devrait être autorisé`)
        else assert.equal(res.body?.code, 'FORBIDDEN', `${role} devrait être refusé`)
      }
    }
  })
})

describe('fiche client', () => {
  test('un client se crée, se lit et se modifie', async () => {
    const { name, siret } = unique('Banque Ouest')
    const sector = await users.admin.post('/sectors', { name_fr: 'Banque et assurance' })
    assert.equal(sector.status, 201, JSON.stringify(sector.body))
    const created = await users.commercial.post('/clients', {
      name: `  ${name}  `,
      siret: `${siret.slice(0, 3)} ${siret.slice(3)}`,
      sector_id: sector.body.id,
      address: '1 rue Exemple',
      postal_code: '44000',
      city: 'Nantes',
      country: 'France',
      email_domain: '@Banque-Ouest.example',
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    assert.deepEqual(
      { ...created.body, id: undefined, created_at: undefined, owner_id: undefined },
      {
        id: undefined,
        name,
        siret,
        sector_id: sector.body.id,
        sector_name: 'Banque et assurance',
        address: '1 rue Exemple',
        postal_code: '44000',
        city: 'Nantes',
        country: 'France',
        email_domain: 'banque-ouest.example',
        citation_rule: 'citable',
        anonymized_label: null,
        owner_id: undefined,
        owner_name: 'commercial@example.com',
        archived_at: null,
        created_at: undefined,
        contacts: [],
      },
    )
    const id = created.body.id as string
    assert.deepEqual((await users.commercial.get(`/clients/${id}`)).body, created.body)

    const updated = await users.admin.patch(`/clients/${id}`, {
      city: 'Lille',
      siret: null,
      email_domain: '',
    })
    assert.equal(updated.status, 200, JSON.stringify(updated.body))
    assert.equal(updated.body.city, 'Lille')
    assert.equal(updated.body.siret, null)
    assert.equal(updated.body.email_domain, null)
    assert.equal(updated.body.name, name)
  })

  test('le créateur est le responsable d’affaires, un autre se choisit parmi les commerciaux', async () => {
    const owners = (await users.commercial.get('/clients/owners')).body as {
      id: string
      name: string
    }[]
    assert.deepEqual(owners.map((owner) => owner.name).sort(), [
      'admin@example.com',
      'autre-commercial@example.com',
      'commercial@example.com',
    ])
    const mine = await createClient(users.commercial)
    const otherOwner = owners.find((owner) => owner.name === 'autre-commercial@example.com')
    const reassigned = await users.commercial.patch(`/clients/${mine.id}`, {
      owner_id: otherOwner?.id,
    })
    assert.equal(reassigned.body.owner_name, 'autre-commercial@example.com')
  })

  test('un responsable qui ne gère pas les clients est refusé', async () => {
    const me = (await users.commercial.get('/auth/me')).body.id as string
    const consultant = await database.pool.query(
      `SELECT id FROM app_user WHERE email = 'hr@example.com'`,
    )
    const res = await users.commercial.post('/clients', {
      name: unique('Client RH').name,
      owner_id: consultant.rows[0].id,
    })
    assert.equal(res.status, 400)
    assert.equal(res.body.code, 'CLIENT_INVALID_REFERENCE')
    const created = await createClient(users.commercial)
    assert.equal(created.owner_id, me)
    const patched = await users.commercial.patch(`/clients/${created.id}`, {
      owner_id: consultant.rows[0].id,
    })
    assert.equal(patched.body.code, 'CLIENT_INVALID_REFERENCE')
  })

  test('le secteur doit exister, rester actif et non fusionné', async () => {
    const unknown = await users.commercial.post('/clients', {
      name: unique('Client secteur').name,
      sector_id: randomUUID(),
    })
    assert.equal(unknown.body.code, 'CLIENT_INVALID_REFERENCE')

    const disabled = (await users.admin.post('/sectors', { name_fr: 'Secteur désactivé' })).body
    await users.admin.patch(`/sectors/${disabled.id}`, { active: false })
    const refused = await users.commercial.post('/clients', {
      name: unique('Client inactif').name,
      sector_id: disabled.id,
    })
    assert.equal(refused.body.code, 'CLIENT_INVALID_REFERENCE')
  })

  test('garder le secteur d’une fiche dont il a été désactivé n’empêche pas de la modifier', async () => {
    const sector = (await users.admin.post('/sectors', { name_fr: 'Secteur bientôt inactif' })).body
    const client = await createClient(users.commercial, { sector_id: sector.id })
    await users.admin.patch(`/sectors/${sector.id}`, { active: false })
    const kept = await users.commercial.patch(`/clients/${client.id}`, {
      city: 'Lille',
      sector_id: sector.id,
    })
    assert.equal(kept.status, 200, JSON.stringify(kept.body))
    assert.equal(kept.body.city, 'Lille')
  })

  test('le secteur et le responsable sont relus sous verrou : une désactivation en cours refuse l’écriture', async () => {
    const sector = (await users.admin.post('/sectors', { name_fr: 'Secteur en cours de départ' }))
      .body
    const leaving = await createAccount(database, 'responsable-partant@example.com', ['commercial'])
    const client = await createClient(users.commercial)
    const holder = await database.pool.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('UPDATE sector SET active = false WHERE id = $1', [sector.id])
      await holder.query('UPDATE app_user SET active = false WHERE email = $1', [
        'responsable-partant@example.com',
      ])
      // Each request waits for the lock of the row it checks, then finds it disabled.
      const writes = Promise.all([
        users.commercial.post('/clients', {
          name: unique('Client verrou').name,
          sector_id: sector.id,
        }),
        users.commercial.patch(`/clients/${client.id}`, { sector_id: sector.id }),
        users.commercial.patch(`/clients/${client.id}`, { owner_id: leaving }),
      ])
      await new Promise((resolve) => setTimeout(resolve, 400))
      await holder.query('COMMIT')
      for (const res of await writes) {
        assert.equal(res.status, 400, JSON.stringify(res.body))
        assert.equal(res.body.code, 'CLIENT_INVALID_REFERENCE')
      }
    } finally {
      holder.release()
    }
  })

  test('la fusion de deux secteurs reporte leurs clients sur le secteur conservé', async () => {
    const [from, into] = (
      await Promise.all(
        ['Industrie A', 'Industrie B'].map((name_fr) => users.admin.post('/sectors', { name_fr })),
      )
    ).map((res) => res.body)
    const client = await createClient(users.commercial, { sector_id: from.id })
    const merged = await users.admin.post(`/sectors/${from.id}/merge`, { target_id: into.id })
    assert.equal(merged.status, 200, JSON.stringify(merged.body))
    const reread = (await users.commercial.get(`/clients/${client.id}`)).body
    assert.equal(reread.sector_id, into.id)
    assert.equal(reread.sector_name, 'Industrie B')
  })

  test('la raison sociale et le SIRET ne désignent qu’un client', async () => {
    const { name, siret } = unique('Doublon')
    await createClient(users.commercial, { name, siret })
    const sameName = await users.commercial.post('/clients', { name: name.toUpperCase() })
    assert.equal(sameName.status, 409)
    assert.equal(sameName.body.code, 'CLIENT_DUPLICATE')
    assert.match(sameName.body.message, /nom/)
    const sameSiret = await users.commercial.post('/clients', {
      name: unique('Autre').name,
      siret,
    })
    assert.equal(sameSiret.body.code, 'CLIENT_DUPLICATE')
    assert.match(sameSiret.body.message, /SIRET/)
    const other = await createClient(users.commercial)
    const renamed = await users.commercial.patch(`/clients/${other.id}`, { name })
    assert.equal(renamed.body.code, 'CLIENT_DUPLICATE')
  })

  test('les entrées invalides sont refusées', async () => {
    for (const body of [
      {},
      { name: '' },
      { name: 'x'.repeat(201) },
      { name: 'Client', siret: '123' },
      { name: 'Client', email_domain: 'pas un domaine' },
      { name: 'Client', sector_id: 'pas-un-uuid' },
      { name: 'Client', owner_id: null },
      { name: 'Client', inconnu: true },
    ]) {
      const res = await users.commercial.post('/clients', body)
      assert.equal(res.body.code, 'VALIDATION_ERROR', JSON.stringify(body))
    }
    const { id } = await createClient(users.commercial)
    assert.equal((await users.commercial.patch(`/clients/${id}`, {})).body.code, 'VALIDATION_ERROR')
    assert.equal((await users.commercial.get('/clients/pas-un-uuid')).body.code, 'VALIDATION_ERROR')
  })

  test('un client inconnu répond introuvable', async () => {
    const id = randomUUID()
    for (const res of [
      await users.commercial.get(`/clients/${id}`),
      await users.commercial.patch(`/clients/${id}`, { city: 'Lille' }),
      await users.commercial.post(`/clients/${id}/archive`),
      await users.commercial.post(`/clients/${id}/restore`),
      await users.commercial.post(`/clients/${id}/contacts`, { name: 'Alex' }),
      await users.commercial.patch(`/clients/${id}/contacts/${randomUUID()}`, { phone: null }),
      await users.commercial.delete(`/clients/${id}/contacts/${randomUUID()}`),
    ]) {
      assert.equal(res.status, 404)
      assert.equal(res.body.code, 'CLIENT_NOT_FOUND')
    }
  })
})

describe('liste des clients', () => {
  test('la liste se filtre par nom, secteur et responsable, et exclut les clients archivés', async () => {
    const sector = (await users.admin.post('/sectors', { name_fr: 'Énergie' })).body
    const alpha = await createClient(users.commercial, {
      name: 'Zeta Energie Liste',
      sector_id: sector.id,
      city: 'Lyon',
    })
    const beta = await createClient(other, { name: 'Zeta Transport Liste' })
    const archived = await createClient(users.commercial, { name: 'Zeta Archive Liste' })
    await users.commercial.post(`/clients/${archived.id}/archive`)

    const names = async (path: string) =>
      ((await users.commercial.get(path)).body.items as { name: string }[]).map((c) => c.name)

    assert.deepEqual(await names('/clients?q=zeta'), ['Zeta Energie Liste', 'Zeta Transport Liste'])
    assert.deepEqual(await names('/clients?q=ZETA&include_archived=true'), [
      'Zeta Archive Liste',
      'Zeta Energie Liste',
      'Zeta Transport Liste',
    ])
    assert.deepEqual(await names(`/clients?q=zeta&sector_id=${sector.id}`), ['Zeta Energie Liste'])
    assert.deepEqual(await names('/clients?q=zeta&mine=true'), ['Zeta Energie Liste'])
    assert.deepEqual(await names('/clients?q=%25'), [], 'le joker % est pris à la lettre')

    const row = (await users.commercial.get('/clients?q=energie')).body.items[0]
    assert.deepEqual(row, {
      id: alpha.id,
      name: 'Zeta Energie Liste',
      sector_id: sector.id,
      sector_name: 'Énergie',
      city: 'Lyon',
      owner_id: alpha.owner_id,
      owner_name: 'commercial@example.com',
      contact_count: 0,
      project_count: 0,
      archived_at: null,
    })
    assert.notEqual(beta.owner_id, alpha.owner_id)
  })

  test('la recherche porte aussi sur le secteur et le SIRET, espaces compris', async () => {
    const sector = (await users.admin.post('/sectors', { name_fr: 'Aéronautique' })).body
    const { id } = await createClient(users.commercial, {
      name: 'Recherche Elargie',
      sector_id: sector.id,
      siret: '555 666 777 00018',
    })
    const ids = async (q: string) =>
      (
        (await users.commercial.get(`/clients?q=${encodeURIComponent(q)}`)).body.items as {
          id: string
        }[]
      ).map((c) => c.id)

    assert.deepEqual(await ids('aéronaut'), [id])
    assert.deepEqual(await ids('55566677700018'), [id])
    assert.deepEqual(await ids('666 777'), [id])
  })

  test('la liste compte les projets', async () => {
    const { id } = await createClient(users.commercial, { name: 'Comptage Projets' })
    for (const name of ['Projet A', 'Projet B']) {
      const res = await users.commercial.post('/projects', {
        client_id: id,
        name,
        start_on: '2026-01-05',
      })
      assert.equal(res.status, 201, JSON.stringify(res.body))
    }
    const [row] = (await users.commercial.get('/clients?q=comptage%20projets')).body.items
    assert.equal(row.project_count, 2)
  })

  test('la liste compte les contacts', async () => {
    const { id } = await createClient(users.commercial, { name: 'Comptage Contacts' })
    await users.commercial.post(`/clients/${id}/contacts`, { name: 'Alex Exemple' })
    await users.commercial.post(`/clients/${id}/contacts`, { name: 'Sam Exemple' })
    const [row] = (await users.commercial.get('/clients?q=comptage')).body.items
    assert.equal(row.contact_count, 2)
  })

  test('la liste se lit par pages et annonce le nombre total de clients', async () => {
    for (const name of ['Page Alpha', 'Page Bravo', 'Page Charlie']) {
      await createClient(users.commercial, { name })
    }
    const read = async (query: string) =>
      (await users.commercial.get(`/clients?q=page%20&${query}`)).body as {
        items: { name: string }[]
        total: number
      }
    const first = await read('limit=2')
    assert.deepEqual(
      first.items.map((c) => c.name),
      ['Page Alpha', 'Page Bravo'],
    )
    assert.equal(first.total, 3)
    const second = await read('limit=2&offset=2')
    assert.deepEqual(
      second.items.map((c) => c.name),
      ['Page Charlie'],
    )
    assert.equal(second.total, 3)
  })

  test('les paramètres invalides sont refusés', async () => {
    for (const path of [
      '/clients?mine=oui',
      '/clients?sector_id=x',
      '/clients?include_archived=1',
      '/clients?limit=0',
      '/clients?limit=201',
      '/clients?offset=-1',
    ]) {
      assert.equal((await users.commercial.get(path)).body.code, 'VALIDATION_ERROR', path)
    }
  })
})

describe('contacts', () => {
  test('un contact s’ajoute, se modifie et se supprime', async () => {
    const { id } = await createClient(users.commercial)
    const added = await users.commercial.post(`/clients/${id}/contacts`, {
      name: ' Alex  Exemple ',
      job_title: 'Responsable achats',
      email: 'Alex@Client.Example',
      phone: '+33 1 23 45 67 89',
    })
    assert.equal(added.status, 201, JSON.stringify(added.body))
    assert.deepEqual(
      { ...added.body, id: undefined },
      {
        id: undefined,
        name: 'Alex Exemple',
        job_title: 'Responsable achats',
        email: 'alex@client.example',
        phone: '+33 1 23 45 67 89',
      },
    )
    const contactId = added.body.id as string

    const patched = await users.commercial.patch(`/clients/${id}/contacts/${contactId}`, {
      phone: null,
      job_title: 'DSI',
    })
    assert.equal(patched.status, 200, JSON.stringify(patched.body))
    assert.equal(patched.body.phone, null)
    assert.equal(patched.body.job_title, 'DSI')
    assert.equal(patched.body.email, 'alex@client.example')

    const detail = (await users.commercial.get(`/clients/${id}`)).body
    assert.deepEqual(detail.contacts, [patched.body])

    const removed = await users.commercial.delete(`/clients/${id}/contacts/${contactId}`)
    assert.equal(removed.status, 204)
    assert.deepEqual((await users.commercial.get(`/clients/${id}`)).body.contacts, [])
  })

  test('un contact se rattache à son client : celui d’un autre client est introuvable', async () => {
    const first = await createClient(users.commercial)
    const second = await createClient(users.commercial)
    const contact = (
      await users.commercial.post(`/clients/${first.id}/contacts`, { name: 'Alex Exemple' })
    ).body
    for (const res of [
      await users.commercial.patch(`/clients/${second.id}/contacts/${contact.id}`, { phone: null }),
      await users.commercial.delete(`/clients/${second.id}/contacts/${contact.id}`),
    ]) {
      assert.equal(res.status, 404)
      assert.equal(res.body.code, 'CLIENT_CONTACT_NOT_FOUND')
    }
    assert.equal((await users.commercial.get(`/clients/${first.id}`)).body.contacts.length, 1)
  })

  test('les contacts sont supprimés avec leur client (RGPD)', async () => {
    const { id } = await createClient(users.commercial)
    await users.commercial.post(`/clients/${id}/contacts`, { name: 'Alex Exemple' })
    await database.pool.query('DELETE FROM client WHERE id = $1', [id])
    const { rows } = await database.pool.query(
      'SELECT 1 FROM client_contact WHERE client_id = $1',
      [id],
    )
    assert.equal(rows.length, 0)
  })

  test('les contacts invalides sont refusés', async () => {
    const { id } = await createClient(users.commercial)
    for (const body of [
      {},
      { name: '' },
      { name: 'Alex', email: 'pas-un-email' },
      { name: 'Alex', phone: 'abc' },
      { name: 'Alex', inconnu: 1 },
    ]) {
      const res = await users.commercial.post(`/clients/${id}/contacts`, body)
      assert.equal(res.body.code, 'VALIDATION_ERROR', JSON.stringify(body))
    }
  })
})

describe('archivage', () => {
  test('un client archivé quitte la liste, reste lisible et se restaure', async () => {
    const { id, name } = (await createClient(users.commercial, {
      name: 'Archivage Cycle',
    })) as { id: string; name: string }
    const archived = await users.commercial.post(`/clients/${id}/archive`)
    assert.equal(archived.status, 200, JSON.stringify(archived.body))
    assert.ok(archived.body.archived_at)
    assert.deepEqual((await users.commercial.get('/clients?q=archivage')).body, {
      items: [],
      total: 0,
    })
    assert.equal((await users.commercial.get(`/clients/${id}`)).body.name, name)

    // Archiving twice keeps the first date.
    const again = await users.commercial.post(`/clients/${id}/archive`)
    assert.equal(again.body.archived_at, archived.body.archived_at)

    const restored = await users.commercial.post(`/clients/${id}/restore`)
    assert.equal(restored.body.archived_at, null)
    assert.equal((await users.commercial.get('/clients?q=archivage')).body.total, 1)
    assert.equal((await users.commercial.post(`/clients/${id}/restore`)).status, 200)
  })

  test('un client archivé ne se modifie plus, ni ses contacts, jusqu’à sa restauration', async () => {
    const { id } = await createClient(users.commercial)
    const contact = (await users.commercial.post(`/clients/${id}/contacts`, { name: 'Alex' })).body
    await users.commercial.post(`/clients/${id}/archive`)
    for (const res of [
      await users.commercial.patch(`/clients/${id}`, { city: 'Lille' }),
      await users.commercial.post(`/clients/${id}/contacts`, { name: 'Sam' }),
      await users.commercial.patch(`/clients/${id}/contacts/${contact.id}`, { phone: null }),
      await users.commercial.delete(`/clients/${id}/contacts/${contact.id}`),
    ]) {
      assert.equal(res.status, 409)
      assert.equal(res.body.code, 'CLIENT_ARCHIVED')
    }
    await users.commercial.post(`/clients/${id}/restore`)
    assert.equal((await users.commercial.patch(`/clients/${id}`, { city: 'Lille' })).status, 200)
  })

  test('le nom d’un client archivé reste réservé', async () => {
    const { id, name } = (await createClient(users.commercial)) as { id: string; name: string }
    await users.commercial.post(`/clients/${id}/archive`)
    const res = await users.commercial.post('/clients', { name })
    assert.equal(res.body.code, 'CLIENT_DUPLICATE')
  })
})
