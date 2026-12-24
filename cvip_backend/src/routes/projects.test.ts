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

/** Roles that manage the projects. */
const PROJECT_MANAGERS: readonly UserRole[] = ['commercial', 'admin']

let database: TestDatabase
let server: TestServer
let api: ApiClient
const users = {} as Record<UserRole, ApiClient>
let consultantId: string
/** A second consultant, with their own account. */
let otherConsultantId: string
let otherConsultant: ApiClient
let clientId: string
let counter = 0

/** `YYYY-MM-DD` date some days from now. */
const inDays = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** Name not used by any other test of the file. */
const unique = (label: string) => `${label} ${++counter}`

/** Creates an item and returns its JSON. */
const create = async (client: ApiClient, path: string, body: Record<string, unknown>) => {
  const res = await client.post(path, body)
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body
}

/** Creates a project of the shared client. */
const createProject = (body: Record<string, unknown> = {}) =>
  create(users.commercial, '/projects', {
    client_id: clientId,
    name: unique('Projet'),
    start_on: '2026-01-05',
    ...body,
  })

/** Creates a project with one mission and returns both. */
const createMission = async (body: Record<string, unknown> = {}) => {
  const project = await createProject()
  const sheet = await create(users.commercial, `/projects/${project.id}/missions`, {
    consultant_id: consultantId,
    role: 'Product Owner',
    start_on: '2026-02-02',
    ...body,
  })
  return { project: sheet, mission: sheet.missions[0] }
}

before(async () => {
  database = await startTestDatabase()
  consultantId = await insertConsultant(database, 'camille@example.com', {
    firstName: 'Camille',
    lastName: 'Exemple',
  })
  otherConsultantId = await insertConsultant(database, 'hugo@example.com', {
    firstName: 'Hugo',
    lastName: 'Fictif',
  })
  for (const role of USER_ROLES) {
    await createAccount(
      database,
      `${role}@example.com`,
      [role],
      role === 'consultant' ? consultantId : null,
    )
  }
  await createAccount(database, 'hugo@example.com', ['consultant'], otherConsultantId)
  server = await startTestServer()
  api = server.api
  for (const role of USER_ROLES) users[role] = await signIn(api, `${role}@example.com`)
  otherConsultant = await signIn(api, 'hugo@example.com')
  clientId = (await create(users.commercial, '/clients', { name: 'Banque Ouest' })).id
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('droits sur les projets et les missions', () => {
  test('toute requête sans session est refusée', async () => {
    assert.equal((await api.get('/projects')).body.code, 'AUTH_REQUIRED')
    assert.equal((await api.get('/missions/mine')).body.code, 'AUTH_REQUIRED')
  })

  test('seuls les commerciaux et les administrateurs gèrent les projets et les missions', async () => {
    const { project, mission } = await createMission()
    for (const role of USER_ROLES) {
      const allowed = PROJECT_MANAGERS.includes(role)
      const attempts = [
        await users[role].get('/projects'),
        await users[role].get('/projects/skills'),
        await users[role].get(`/projects/${project.id}`),
        await users[role].post('/projects', {
          client_id: clientId,
          name: `Projet de ${role}`,
          start_on: '2026-01-01',
        }),
        await users[role].patch(`/projects/${project.id}`, { description: 'Modifié' }),
        await users[role].delete(`/projects/${project.id}`),
        await users[role].post(`/projects/${project.id}/missions`, {
          consultant_id: otherConsultantId,
          role: `Rôle ${role}`,
          start_on: '2026-03-01',
        }),
        await users[role].patch(`/missions/${mission.id}`, { occupancy: 50 }),
        await users[role].delete(`/missions/${randomUUID()}`),
      ]
      for (const res of attempts) {
        if (allowed) assert.notEqual(res.body?.code, 'FORBIDDEN', `${role} devrait être autorisé`)
        else assert.equal(res.body?.code, 'FORBIDDEN', `${role} devrait être refusé`)
      }
    }
  })
})

describe('fiche projet', () => {
  test('un projet se crée, se lit et se modifie', async () => {
    const name = unique('Refonte')
    const created = await createProject({
      name: `  ${name} `,
      description: '- Panier\n- Paiement',
      start_on: '2026-01-05',
      end_on: '2026-02-28',
      skills: ['Kafka', 'API REST', 'kafka'],
    })
    assert.equal(created.name, name)
    assert.equal(created.description, '- Panier\n- Paiement')
    assert.equal(created.start_on, '2026-01-05')
    assert.equal(created.end_on, '2026-02-28')
    assert.equal(created.client_name, 'Banque Ouest')
    assert.equal(created.owner_name, 'commercial@example.com')
    assert.equal(created.cv_label, `Banque Ouest — ${name}`)
    assert.deepEqual(created.skills, ['Kafka', 'API REST'])
    assert.deepEqual(created.missions, [])
    assert.deepEqual((await users.commercial.get(`/projects/${created.id}`)).body, created)

    const updated = await users.admin.patch(`/projects/${created.id}`, {
      end_on: null,
      skills: ['API REST'],
    })
    assert.equal(updated.status, 200, JSON.stringify(updated.body))
    assert.equal(updated.body.end_on, null)
    assert.deepEqual(updated.body.skills, ['API REST'])
    assert.equal(updated.body.name, name)
  })

  test('les entrées invalides sont refusées', async () => {
    const valid = { client_id: clientId, name: unique('Invalide'), start_on: '2026-01-05' }
    for (const body of [
      { ...valid, client_id: undefined },
      { ...valid, name: ' ' },
      { ...valid, start_on: null },
      { ...valid, start_on: '2026-02-30' },
      { ...valid, end_on: '2026-01-04' },
      { ...valid, description: '<b>gras</b>' },
      { ...valid, skills: 'Kafka' },
      { ...valid, inconnu: true },
    ]) {
      const res = await users.commercial.post('/projects', body)
      assert.equal(res.body.code, 'VALIDATION_ERROR', JSON.stringify(body))
    }
    const project = await createProject({ start_on: '2026-01-05' })
    const reversed = await users.commercial.patch(`/projects/${project.id}`, {
      end_on: '2025-12-31',
    })
    assert.equal(reversed.body.code, 'VALIDATION_ERROR')
    const moved = await users.commercial.patch(`/projects/${project.id}`, { client_id: clientId })
    assert.equal(moved.body.code, 'VALIDATION_ERROR')
  })

  test('le nom est unique chez un client, pas entre deux clients', async () => {
    const project = await createProject({ name: unique('Portail') })
    const taken = await users.commercial.post('/projects', {
      client_id: clientId,
      name: project.name.toUpperCase(),
      start_on: '2026-01-05',
    })
    assert.equal(taken.body.code, 'PROJECT_DUPLICATE')
    const elsewhere = await create(users.commercial, '/clients', { name: unique('Client') })
    await createProject({ client_id: elsewhere.id, name: project.name })
  })

  test('un client archivé ou inconnu ne reçoit plus de projet, mais garde les siens modifiables', async () => {
    const client = await create(users.commercial, '/clients', { name: unique('Archivé') })
    const project = await createProject({ client_id: client.id })
    await users.commercial.post(`/clients/${client.id}/archive`)
    for (const id of [client.id, randomUUID()]) {
      const refused = await users.commercial.post('/projects', {
        client_id: id,
        name: unique('Refusé'),
        start_on: '2026-01-05',
      })
      assert.equal(refused.status, 400)
      assert.equal(refused.body.code, 'PROJECT_INVALID_REFERENCE')
    }
    const closed = await users.commercial.patch(`/projects/${project.id}`, { end_on: '2026-06-30' })
    assert.equal(closed.status, 200)
  })

  test('un projet se supprime seulement sans mission', async () => {
    const { project, mission } = await createMission()
    const refused = await users.commercial.delete(`/projects/${project.id}`)
    assert.equal(refused.status, 409)
    assert.equal(refused.body.code, 'PROJECT_NOT_EMPTY')
    const emptied = await users.commercial.delete(`/missions/${mission.id}`)
    assert.deepEqual(emptied.body.missions, [])
    assert.equal((await users.commercial.delete(`/projects/${project.id}`)).status, 204)
    const gone = await users.commercial.get(`/projects/${project.id}`)
    assert.equal(gone.body.code, 'PROJECT_NOT_FOUND')
    const again = await users.commercial.delete(`/projects/${project.id}`)
    assert.equal(again.body.code, 'PROJECT_NOT_FOUND')
  })

  test('le libellé sur les CV suit la règle de présentation du client', async () => {
    const client = await create(users.commercial, '/clients', {
      name: unique('Confidentiel'),
      citation_rule: 'anonymized',
      anonymized_label: 'Banque régionale',
    })
    const project = await createProject({ client_id: client.id, name: 'Paiement' })
    assert.equal(project.cv_label, 'Banque régionale — Paiement')
    await users.commercial.patch(`/clients/${client.id}`, { citation_rule: 'not_citable' })
    const hidden = await users.commercial.get(`/projects/${project.id}`)
    assert.equal(hidden.body.cv_label, 'Paiement')
  })
})

describe('règle de présentation d’un client', () => {
  test('un client est citable par défaut et l’anonymiser exige un libellé', async () => {
    const client = await create(users.commercial, '/clients', { name: unique('Règle') })
    assert.equal(client.citation_rule, 'citable')
    assert.equal(client.anonymized_label, null)
    const path = `/clients/${client.id}`
    const refused = await users.commercial.patch(path, { citation_rule: 'anonymized' })
    assert.equal(refused.body.code, 'VALIDATION_ERROR')
    const accepted = await users.commercial.patch(path, {
      citation_rule: 'anonymized',
      anonymized_label: 'Grand compte',
    })
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body))
    const cleared = await users.commercial.patch(path, { anonymized_label: null })
    assert.equal(cleared.body.code, 'VALIDATION_ERROR')
    const created = await users.commercial.post('/clients', {
      name: unique('Sans libellé'),
      citation_rule: 'anonymized',
    })
    assert.equal(created.body.code, 'VALIDATION_ERROR')
  })
})

describe('liste des projets', () => {
  test('chaque projet nomme ses consultants, et la fiche donne leur poste', async () => {
    await database.pool.query(
      `INSERT INTO master_cv (consultant_id, job_title_fr) VALUES ($1, 'Cheffe de produit')
       ON CONFLICT (consultant_id) DO UPDATE SET job_title_fr = EXCLUDED.job_title_fr`,
      [consultantId],
    )
    const project = await createProject({ name: 'Projet Équipe' })
    for (const consultant_id of [otherConsultantId, consultantId]) {
      await create(users.commercial, `/projects/${project.id}/missions`, {
        consultant_id,
        role: 'Développeur',
        start_on: '2026-02-02',
      })
    }

    const [row] = (await users.commercial.get('/projects?q=projet%20%C3%A9quipe')).body.items
    assert.deepEqual(row.consultants, [
      { id: consultantId, name: 'Camille Exemple' },
      { id: otherConsultantId, name: 'Hugo Fictif' },
    ])
    assert.equal(row.consultant_count, 2)

    const sheet = (await users.commercial.get(`/projects/${project.id}`)).body
    const titles = Object.fromEntries(
      (sheet.missions as { consultant_id: string; consultant_job_title: string | null }[]).map(
        (m) => [m.consultant_id, m.consultant_job_title],
      ),
    )
    assert.deepEqual(titles, { [consultantId]: 'Cheffe de produit', [otherConsultantId]: null })
  })

  test('les critères se combinent et la liste se lit par pages', async () => {
    const client = await create(users.admin, '/clients', { name: unique('Énergie Liste') })
    const past = await createProject({
      client_id: client.id,
      name: 'Liste passé',
      start_on: '2024-01-01',
      end_on: '2024-12-31',
      skills: ['Compétence de liste'],
    })
    const current = await createProject({
      client_id: client.id,
      name: 'Liste en cours',
      start_on: '2025-01-01',
    })
    const next = await createProject({
      client_id: client.id,
      name: 'Liste à venir',
      start_on: inDays(30),
    })
    /** Identifiers of the projects of the client matching the criteria. */
    const ids = async (query: string, actor = users.commercial) => {
      const res = await actor.get(`/projects?client_id=${client.id}${query}`)
      assert.equal(res.status, 200, JSON.stringify(res.body))
      return res.body.items.map((item: { id: string }) => item.id)
    }
    assert.deepEqual(await ids(''), [next.id, current.id, past.id])
    assert.deepEqual(await ids('&status=ended'), [past.id])
    assert.deepEqual(await ids('&status=ongoing'), [current.id])
    assert.deepEqual(await ids('&status=upcoming'), [next.id])
    assert.deepEqual(await ids('&q=en%20cours'), [current.id])
    assert.deepEqual(await ids(`&q=${encodeURIComponent(client.name)}`), [
      next.id,
      current.id,
      past.id,
    ])
    // The administrator created the client: they follow it, the commercial does not.
    assert.deepEqual(await ids('&mine=true'), [])
    assert.equal((await ids('&mine=true', users.admin)).length, 3)

    const skills = (await users.commercial.get('/projects/skills')).body
    const skill = skills.find((item: { name: string }) => item.name === 'Compétence de liste')
    assert.ok(skill)
    assert.deepEqual(await ids(`&skill_id=${skill.id}`), [past.id])

    const page = await users.commercial.get(`/projects?client_id=${client.id}&limit=1&offset=1`)
    assert.equal(page.body.total, 3)
    assert.equal(page.body.items.length, 1)
    assert.equal(page.body.items[0].id, current.id)
    const invalid = await users.commercial.get('/projects?status=perdu')
    assert.equal(invalid.body.code, 'VALIDATION_ERROR')
  })

  test('un consultant revenu sur un projet ne compte qu’une fois', async () => {
    const { project } = await createMission({ start_on: '2026-02-02' })
    await create(users.commercial, `/projects/${project.id}/missions`, {
      consultant_id: consultantId,
      role: 'Product Owner',
      start_on: '2026-09-01',
    })
    const sheet = await users.commercial.get(`/projects/${project.id}`)
    assert.equal(sheet.body.missions.length, 2)
    assert.equal(sheet.body.consultant_count, 1)
  })
})

describe('missions', () => {
  test('un projet reçoit plusieurs consultants, chacun avec son rôle, son taux et ses dates', async () => {
    const { project, mission } = await createMission({
      occupancy: 50,
      planned_end_on: '2027-03-31',
    })
    assert.equal(mission.consultant_name, 'Camille Exemple')
    assert.equal(mission.occupancy, 50)
    assert.equal(mission.planned_end_on, '2027-03-31')
    assert.equal(mission.actual_end_on, null)
    assert.equal(mission.status, 'ongoing')
    assert.equal(mission.described, false)
    const sheet = await create(users.commercial, `/projects/${project.id}/missions`, {
      consultant_id: otherConsultantId,
      role: 'Développeur',
      start_on: inDays(10),
    })
    assert.deepEqual(
      sheet.missions.map((m: Record<string, unknown>) => [
        m.consultant_name,
        m.occupancy,
        m.status,
      ]),
      [
        ['Camille Exemple', 50, 'ongoing'],
        ['Hugo Fictif', 100, 'upcoming'],
      ],
    )
  })

  test('le dernier jour, le projet et la mission sont encore en cours', async () => {
    const { project, mission } = await createMission()
    const closed = await users.commercial.patch(`/missions/${mission.id}`, {
      actual_end_on: inDays(0),
    })
    assert.equal(closed.body.missions[0].status, 'ongoing')
    const last = await users.commercial.patch(`/projects/${project.id}`, { end_on: inDays(0) })
    assert.equal(last.body.status, 'ongoing')
  })

  test('la fin réelle termine la mission, pas la fin prévue', async () => {
    const { mission } = await createMission({ planned_end_on: '2026-02-27' })
    assert.equal(mission.status, 'ongoing')
    const ended = await users.commercial.patch(`/missions/${mission.id}`, {
      actual_end_on: '2026-03-31',
    })
    assert.equal(ended.body.missions[0].status, 'ended')
  })

  test('les entrées invalides sont refusées', async () => {
    const { project, mission } = await createMission()
    const valid = { consultant_id: otherConsultantId, role: 'Testeur', start_on: '2026-02-02' }
    for (const body of [
      { ...valid, role: '' },
      { ...valid, occupancy: 0 },
      { ...valid, occupancy: 101 },
      { ...valid, occupancy: 12.5 },
      { ...valid, planned_end_on: '2026-02-01' },
      { ...valid, actual_end_on: '2026-02-01' },
      { ...valid, achievements: 'Réservé au consultant' },
    ]) {
      const res = await users.commercial.post(`/projects/${project.id}/missions`, body)
      assert.equal(res.body.code, 'VALIDATION_ERROR', JSON.stringify(body))
    }
    const reversed = await users.commercial.patch(`/missions/${mission.id}`, {
      actual_end_on: '2026-02-01',
    })
    assert.equal(reversed.body.code, 'VALIDATION_ERROR')
    const moved = await users.commercial.patch(`/missions/${mission.id}`, {
      consultant_id: otherConsultantId,
    })
    assert.equal(moved.body.code, 'VALIDATION_ERROR')
  })

  test('un doublon, un consultant désactivé et un élément inconnu sont refusés', async () => {
    const { project } = await createMission()
    const path = `/projects/${project.id}/missions`
    const again = { consultant_id: consultantId, role: 'Autre rôle', start_on: '2026-02-02' }
    assert.equal((await users.commercial.post(path, again)).body.code, 'MISSION_DUPLICATE')

    const left = await insertConsultant(database, 'partie@example.com')
    await database.pool.query('UPDATE consultant SET active = false WHERE id = $1', [left])
    for (const id of [left, randomUUID()]) {
      const res = await users.commercial.post(path, { ...again, consultant_id: id })
      assert.equal(res.status, 400)
      assert.equal(res.body.code, 'MISSION_INVALID_REFERENCE')
    }
    const unknown = randomUUID()
    const noProject = await users.commercial.post(`/projects/${unknown}/missions`, again)
    assert.equal(noProject.body.code, 'PROJECT_NOT_FOUND')
    const noMission = await users.commercial.patch(`/missions/${unknown}`, { role: 'X' })
    assert.equal(noMission.body.code, 'MISSION_NOT_FOUND')
    assert.equal(
      (await users.commercial.delete(`/missions/${unknown}`)).body.code,
      'MISSION_NOT_FOUND',
    )
  })
})

describe('contribution du consultant', () => {
  test('le consultant lit ses missions avec leur projet et les complète', async () => {
    const { project, mission } = await createMission()
    await users.commercial.patch(`/projects/${project.id}`, { skills: ['Kafka'] })
    const mine = await users.consultant.get('/missions/mine')
    assert.equal(mine.status, 200)
    const listed = mine.body.find((m: { id: string }) => m.id === mission.id)
    assert.equal(listed.project_name, project.name)
    assert.equal(listed.client_name, 'Banque Ouest')
    assert.equal(listed.created_by_name, 'commercial@example.com')
    assert.deepEqual(listed.project_skills, ['Kafka'])

    const path = `/missions/${mission.id}/contribution`
    const partial = await users.consultant.patch(path, {
      team_context: '2 équipes de 8 personnes',
      achievements: '- Pilotage du backlog',
    })
    assert.equal(partial.status, 200, JSON.stringify(partial.body))
    assert.equal(partial.body.described, false)
    const complete = await users.consultant.patch(path, { skills: ['Scrum'] })
    assert.equal(complete.body.described, true)
    assert.equal(complete.body.achievements, '- Pilotage du backlog')
    assert.deepEqual((await users.consultant.get(`/missions/${mission.id}`)).body, complete.body)

    const sheet = await users.commercial.get(`/projects/${project.id}`)
    assert.equal(sheet.body.missions[0].described, true)
    assert.deepEqual(sheet.body.missions[0].skills, ['Scrum'])
  })

  test('le rôle et les dates restent au commercial', async () => {
    const { mission } = await createMission()
    const res = await users.consultant.patch(`/missions/${mission.id}/contribution`, {
      role: 'Directeur',
    })
    assert.equal(res.body.code, 'VALIDATION_ERROR')
  })

  test('la mission d’un autre est introuvable et la refuser ne crée aucune compétence', async () => {
    const { mission } = await createMission()
    const read = await otherConsultant.get(`/missions/${mission.id}`)
    assert.equal(read.status, 404)
    assert.equal(read.body.code, 'MISSION_NOT_FOUND')
    const written = await otherConsultant.patch(`/missions/${mission.id}/contribution`, {
      skills: ['Compétence jamais créée'],
    })
    assert.equal(written.body.code, 'MISSION_NOT_FOUND')
    const { rows } = await database.pool.query(
      `SELECT 1 FROM skill WHERE name = 'Compétence jamais créée'`,
    )
    assert.equal(rows.length, 0)
    const mine = (await otherConsultant.get('/missions/mine')).body
    assert.ok(!mine.some((m: { id: string }) => m.id === mission.id))
  })

  test('un compte sans fiche consultant n’a pas de missions', async () => {
    assert.equal((await users.commercial.get('/missions/mine')).body.code, 'FORBIDDEN')
  })
})

test('la fusion de deux compétences reporte les projets et les missions', async () => {
  const [source, target] = await Promise.all(
    ['ReactJS fusion', 'React fusion'].map((name) => create(users.admin, '/skills', { name })),
  )
  const { project, mission } = await createMission()
  await users.commercial.patch(`/projects/${project.id}`, {
    skills: ['ReactJS fusion', 'Autre fusion', 'React fusion'],
  })
  await users.consultant.patch(`/missions/${mission.id}/contribution`, {
    skills: ['ReactJS fusion'],
  })
  const merged = await users.admin.post(`/skills/${source.id}/merge`, { target_id: target.id })
  assert.equal(merged.status, 200, JSON.stringify(merged.body))
  const sheet = (await users.commercial.get(`/projects/${project.id}`)).body
  assert.deepEqual(sheet.skills, ['React fusion', 'Autre fusion'])
  assert.deepEqual(sheet.missions[0].skills, ['React fusion'])
})
