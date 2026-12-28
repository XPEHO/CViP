/** Missions on the master CV: those of the commercial team, read from their sheet, and those the consultant adds. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { USER_ROLES } from '../entities/roles.ts'
import type { UserRole } from '../entities/roles.ts'
import {
  createAccount,
  insertConsultant,
  putCv,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

/** Mission of a master CV experience, as the API gives it. */
interface MissionJson {
  id: string
  linked: boolean
  client_id: string | null
  client_name: string
  project_name: string | null
  team_context: string | null
  owner_name: string | null
  kept_apart_from: string[]
  twin_id: string | null
}

/** Experience of a master CV, as the API gives it. */
interface ExperienceJson {
  kind: string
  company: string
  title: string
  start_date: string
  end_date: string | null
  description: string
  skills: string[]
  mission?: MissionJson
}

let database: TestDatabase
let server: TestServer
const users = {} as Record<UserRole, ApiClient>
let counter = 0

/** `YYYY-MM-DD` date some days from now. */
const inDays = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** Name not used by any other test of the file. */
const unique = (label: string) => `${label} ${++counter}`

/** Creates an item as the commercial and returns its JSON. */
const create = async (path: string, body: object) => {
  const res = await users.commercial.post(path, body)
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body
}

/** New consultant with an account, and what a test does with their CV. */
const newConsultant = async () => {
  const email = `${unique('consultant').replace(' ', '-')}@example.com`
  const id = await insertConsultant(database, email, { firstName: 'Camille', lastName: 'Exemple' })
  await createAccount(database, email, ['consultant'], id)
  const api = await signIn(server.api, email)
  const path = `/consultants/${id}/cv`
  /** Master CV as the consultant reads it. */
  const read = async () => {
    const res = await api.get(path)
    assert.equal(res.status, 200, JSON.stringify(res.body))
    return res.body as {
      content: { experiences: ExperienceJson[] }
      upcoming_missions: Record<string, unknown>[]
      updated_at: string
    }
  }
  /** Saves these experiences on the CV as it is now. */
  const save = async (experiences: object[]) => {
    const { content } = await read()
    const res = await putCv(api, path, { content: { ...content, experiences } })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    return res.body.content.experiences as ExperienceJson[]
  }
  return { id, api, path, read, save }
}

/** New client of the commercial. */
const newClient = (body: object = {}) => create('/clients', { name: unique('Client'), ...body })

/** Puts a consultant on a new project of a client; returns the project sheet and the mission. */
const assign = async (consultantId: string, clientId: string, body: object = {}) => {
  const project = await create('/projects', {
    client_id: clientId,
    name: unique('Projet'),
    start_on: '2024-01-01',
  })
  const sheet = await create(`/projects/${project.id}/missions`, {
    consultant_id: consultantId,
    role: 'Product Owner',
    start_on: '2025-02-01',
    ...body,
  })
  return { project: sheet, mission: sheet.missions[0] }
}

/** Mission typed by a consultant. */
const typed = (mission: object, body: object = {}) => ({
  kind: 'mission',
  company: '',
  title: 'Développeuse',
  start_date: '2025-01-01',
  end_date: null,
  description: 'Refonte du portail.',
  skills: [],
  mission,
  ...body,
})

before(async () => {
  database = await startTestDatabase()
  server = await startTestServer()
  for (const role of USER_ROLES) {
    const consultantId =
      role === 'consultant' ? await insertConsultant(database, 'role@example.com') : null
    await createAccount(database, `${role}@example.com`, [role], consultantId)
    users[role] = await signIn(server.api, `${role}@example.com`)
  }
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('missions du commercial sur le CV maître', () => {
  test('une mission commencée est sur le CV, en cours jusqu’à sa fin réelle', async () => {
    const { id, read } = await newConsultant()
    const client = await newClient()
    const { project, mission } = await assign(id, client.id, { planned_end_on: '2030-01-31' })

    const [experience] = (await read()).content.experiences
    assert.deepEqual(experience, {
      kind: 'mission',
      company: client.name,
      title: 'Product Owner',
      start_date: '2025-02-01',
      end_date: null,
      description: '',
      skills: [],
      mission: {
        id: mission.id,
        linked: true,
        client_id: client.id,
        client_name: client.name,
        project_name: project.name,
        team_context: null,
        owner_name: 'commercial@example.com',
        kept_apart_from: [],
        twin_id: null,
      },
    })

    await users.commercial.patch(`/missions/${mission.id}`, {
      role: 'Cheffe de projet',
      actual_end_on: '2025-06-30',
    })
    const [ended] = (await read()).content.experiences
    assert.equal(ended?.title, 'Cheffe de projet')
    assert.equal(ended?.end_date, '2025-06-30')

    await users.commercial.delete(`/missions/${mission.id}`)
    assert.deepEqual((await read()).content.experiences, [])
  })

  test('une mission à venir attend son premier jour', async () => {
    const { id, read } = await newConsultant()
    const client = await newClient()
    const { project } = await assign(id, client.id, { start_on: inDays(1) })
    await assign(id, client.id, { start_on: inDays(0), role: 'Testeuse' })

    const cv = await read()
    assert.deepEqual(
      cv.content.experiences.map((e) => e.title),
      ['Testeuse'],
    )
    assert.deepEqual(cv.upcoming_missions, [
      {
        client_name: client.name,
        project_name: project.name,
        role: 'Product Owner',
        start_on: inDays(1),
      },
    ])
  })

  test('le nom d’un client anonymisé ou non citable n’est jamais dans le contenu du CV', async () => {
    const { id, path, read } = await newConsultant()
    const client = await newClient({
      citation_rule: 'anonymized',
      anonymized_label: 'Banque régionale',
    })
    await assign(id, client.id)
    assert.equal((await read()).content.experiences[0]?.company, 'Banque régionale')
    const version = await create(`/consultants/${id}/versions`, { name: 'Anonyme' })
    assert.ok(!JSON.stringify(version.content).includes(client.name))

    await users.commercial.patch(`/clients/${client.id}`, { citation_rule: 'not_citable' })
    assert.equal((await read()).content.experiences[0]?.company, '')
    const hidden = await create(`/consultants/${id}/versions`, { name: 'Sans client' })
    assert.equal(hidden.content.experiences[0].company, '')
    assert.ok(!JSON.stringify(hidden.content).includes(client.name))
    // A version without the client is saved as it is.
    const saved = await users.commercial.patch(`/versions/${hidden.id}`, {
      content: hidden.content,
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    for (const page of [`${path}/preview`, `/versions/${hidden.id}/preview`]) {
      const html = (await users.commercial.get(page)).body as string
      assert.ok(!String(html).includes(client.name))
      assert.ok(!String(html).includes('class="cv-company"'))
    }
  })

  test('seul qui modifie le CV lit le vrai client et le projet', async () => {
    const { id, path } = await newConsultant()
    await assign(id, (await newClient()).id)
    for (const role of ['commercial', 'manager', 'hr'] as const) {
      const cv = (await users[role].get(path)).body
      assert.equal(cv.content.experiences[0].mission, undefined, role)
      assert.deepEqual(cv.upcoming_missions, [], role)
    }
    assert.ok((await users.admin.get(path)).body.content.experiences[0].mission)
  })

  test('le consultant n’écrit que ses textes : le poste, le client et les dates restent', async () => {
    const { id, read, save } = await newConsultant()
    const client = await newClient()
    const { project, mission } = await assign(id, client.id)
    const [experience] = (await read()).content.experiences

    const [saved] = await save([
      {
        ...experience,
        title: 'Directrice',
        company: 'Autre',
        start_date: '2020-01-01',
        end_date: '2020-02-01',
        description: '- Pilotage du backlog',
        skills: ['Scrum'],
        mission: { ...experience?.mission, team_context: 'Équipe agile de 8 personnes' },
      },
    ])
    assert.equal(saved?.title, 'Product Owner')
    assert.equal(saved?.company, client.name)
    assert.equal(saved?.start_date, '2025-02-01')
    assert.equal(saved?.end_date, null)
    assert.equal(saved?.description, '- Pilotage du backlog')
    assert.deepEqual(saved?.skills, ['Scrum'])
    assert.equal(saved?.mission?.team_context, 'Équipe agile de 8 personnes')

    const sheet = (await users.commercial.get(`/projects/${project.id}`)).body
    assert.equal(sheet.missions[0].id, mission.id)
    assert.equal(sheet.missions[0].described, true)
    // What the consultant wrote is read on their CV only.
    for (const key of ['team_context', 'achievements', 'skills']) {
      assert.equal(key in sheet.missions[0], false, key)
    }
  })

  test('une mission absente de l’envoi reste, et celle d’un autre n’est pas touchée', async () => {
    const [mine, other] = [await newConsultant(), await newConsultant()]
    const client = await newClient()
    await assign(mine.id, client.id)
    await assign(other.id, client.id)
    const [theirs] = (await other.read()).content.experiences

    const saved = await mine.save([{ ...theirs, description: 'Volé' }])
    assert.equal(saved.length, 1)
    assert.equal(saved[0]?.description, '')
    assert.equal((await other.read()).content.experiences[0]?.description, '')
  })

  test('l’ordre choisi est gardé, une nouvelle mission se range par date', async () => {
    const { id, read, save } = await newConsultant()
    const client = await newClient()
    await assign(id, client.id, { role: 'A', start_on: '2020-01-01', actual_end_on: '2020-12-31' })
    await assign(id, client.id, { role: 'B', start_on: '2022-01-01', actual_end_on: '2022-12-31' })
    /** Job titles, in the order of the CV. */
    const titles = (list: ExperienceJson[]) => list.map((e) => e.title)
    const listed = (await read()).content.experiences
    assert.deepEqual(titles(listed), ['B', 'A'])

    assert.deepEqual(titles(await save(listed.toReversed())), ['A', 'B'])
    await assign(id, client.id, { role: 'C', start_on: '2021-01-01', actual_end_on: '2021-12-31' })
    await assign(id, client.id, { role: 'D', start_on: '2019-01-01' })
    assert.deepEqual(titles((await read()).content.experiences), ['D', 'C', 'A', 'B'])
  })

  test('une mission modifiée par le commercial date le CV et refuse une saisie plus ancienne', async () => {
    const { id, api, path, read } = await newConsultant()
    const { mission } = await assign(id, (await newClient()).id)
    const opened = await read()
    await users.commercial.patch(`/missions/${mission.id}`, { occupancy: 50 })
    assert.equal((await read()).updated_at, opened.updated_at)
    await users.commercial.patch(`/missions/${mission.id}`, { role: 'Autre rôle' })
    const late = await api.put(path, { content: opened.content, updated_at: opened.updated_at })
    assert.equal(late.body.code, 'CV_CONFLICT')
  })

  test('enregistrer un CV sans rien y changer ne le date pas', async () => {
    const { id, read, save } = await newConsultant()
    const client = await newClient()
    await assign(id, client.id)
    await save([
      ...(await read()).content.experiences,
      typed({ client_id: client.id }, { end_date: '2025-01-31' }),
    ])
    const before = await read()
    await save(before.content.experiences)
    assert.deepEqual(await read(), before)
  })
})

describe('mission ajoutée par le consultant', () => {
  test('elle suit la règle de citation du client choisi et garde son identité', async () => {
    const { save } = await newConsultant()
    const client = await newClient({ citation_rule: 'not_citable' })
    const [added] = await save([
      typed({
        client_id: client.id,
        project_name: 'Portail',
        team_context: 'Trois équipes',
      }),
    ])
    assert.equal(added?.company, '')
    assert.deepEqual(added?.mission, {
      id: added?.mission?.id,
      linked: false,
      client_id: client.id,
      client_name: client.name,
      project_name: 'Portail',
      team_context: 'Trois équipes',
      owner_name: null,
      kept_apart_from: [],
      twin_id: null,
    })
    const [changed] = await save([{ ...added, title: 'Architecte' }])
    assert.equal(changed?.title, 'Architecte')
    assert.equal(changed?.mission?.id, added?.mission?.id)
  })

  test('un client absent de la liste s’écrit librement', async () => {
    const { api, path, save } = await newConsultant()
    const [added] = await save([typed({}, { company: 'Client libre' })])
    assert.equal(added?.company, 'Client libre')
    assert.equal(added?.mission?.client_name, 'Client libre')
    assert.equal(added?.mission?.client_id, null)
    const refused = await putCv(api, path, { content: { experiences: [typed({})] } })
    assert.equal(refused.body.code, 'VALIDATION_ERROR')
  })

  test('un client inconnu ou archivé est refusé, sauf s’il y est déjà', async () => {
    const { api, path, save } = await newConsultant()
    const client = await newClient()
    const kept = await save([typed({ client_id: client.id })])
    await users.commercial.post(`/clients/${client.id}/archive`)
    assert.equal((await save([{ ...kept[0], title: 'Autre' }]))[0]?.title, 'Autre')
    for (const id of [randomUUID(), client.id]) {
      const other = await newConsultant()
      const res = await putCv(other.api, other.path, {
        content: { experiences: [typed({ client_id: id })] },
      })
      assert.equal(res.status, 400)
      assert.equal(res.body.code, 'CLIENT_INVALID_REFERENCE')
    }
    assert.equal((await api.get(path)).status, 200)
  })

  test('les noms des clients actifs sont donnés, et rien d’autre de leur fiche', async () => {
    const { api } = await newConsultant()
    const client = await newClient({ citation_rule: 'not_citable', city: 'Lille' })
    const archived = await newClient()
    await users.commercial.post(`/clients/${archived.id}/archive`)
    const names = (await api.get('/clients/names')).body as Record<string, unknown>[]
    assert.deepEqual(
      names.find(({ id }) => id === client.id),
      { id: client.id, name: client.name, cv_name: null },
    )
    assert.ok(!names.some(({ id }) => id === archived.id))
    assert.equal((await users.hr.get('/clients/names')).body.code, 'FORBIDDEN')
    assert.equal((await api.get(`/clients/${client.id}`)).body.code, 'FORBIDDEN')
  })

  test('le doublon d’une mission du commercial est signalé jusqu’à ce qu’on garde les deux', async () => {
    const { id, read, save } = await newConsultant()
    const client = await newClient()
    await save([
      typed({ client_id: client.id }),
      typed({}, { company: client.name.toUpperCase(), start_date: '2025-03-01' }),
      typed({ client_id: client.id }, { start_date: '2020-01-01', end_date: '2020-06-30' }),
    ])
    const { mission } = await assign(id, client.id)
    /** Twin of each mission added by the consultant. */
    const twins = (list: ExperienceJson[]) =>
      list.filter((e) => !e.mission?.linked).map((e) => e.mission?.twin_id)
    const listed = (await read()).content.experiences
    assert.deepEqual(twins(listed), [mission.id, mission.id, null])

    const kept = await save(
      listed.map((e) =>
        e.mission?.twin_id ? { ...e, mission: { ...e.mission, kept_apart_from: [mission.id] } } : e,
      ),
    )
    assert.deepEqual(twins(kept), [null, null, null])
  })
})

describe('missions ajoutées, vues du commercial', () => {
  /** Declared missions of one consultant, as the commercial lists them. */
  const declaredOf = async (consultantId: string) => {
    const res = await users.commercial.get('/missions/declared')
    assert.equal(res.status, 200, JSON.stringify(res.body))
    return (res.body as { id: string; consultant_id: string }[]).filter(
      (item) => item.consultant_id === consultantId,
    )
  }

  test('seules celles en cours, sans doublon ni refus, sont à créer', async () => {
    const { id, save } = await newConsultant()
    const client = await newClient()
    const [running] = await save([
      typed({ client_id: client.id, project_name: 'Portail' }),
      typed({ client_id: client.id }, { end_date: '2025-02-28' }),
      {
        ...typed({}, { company: 'Avant', start_date: '2018-01-01', end_date: '2019-01-01' }),
        kind: 'previous',
      },
    ])
    assert.deepEqual(await declaredOf(id), [
      {
        id: running?.mission?.id,
        consultant_id: id,
        consultant_name: 'Camille Exemple',
        client_id: client.id,
        client_name: client.name,
        project_name: 'Portail',
        role: 'Développeuse',
        start_on: '2025-01-01',
      },
    ])

    const path = `/missions/declared/${running?.mission?.id}`
    assert.equal((await users.commercial.patch(path, { dismissed: true })).status, 204)
    assert.deepEqual(await declaredOf(id), [])
    // A save of the CV keeps the decision.
    await save([typed({ id: running?.mission?.id, client_id: client.id }, { title: 'Autre' })])
    assert.deepEqual(await declaredOf(id), [])
    assert.equal((await users.commercial.patch(path, { dismissed: false })).status, 204)
    assert.equal((await declaredOf(id)).length, 1)

    await assign(id, client.id)
    assert.deepEqual(await declaredOf(id), [])
  })

  test('ignorer une mission ne date pas le CV', async () => {
    const { read, save } = await newConsultant()
    const [added] = await save([typed({}, { company: 'Client libre' })])
    const { updated_at } = await read()
    await users.commercial.patch(`/missions/declared/${added?.mission?.id}`, { dismissed: true })
    assert.equal((await read()).updated_at, updated_at)
  })

  test('ignorer une mission attend l’enregistrement en cours du CV', async () => {
    const { id, save } = await newConsultant()
    const [added] = await save([typed({}, { company: 'Client libre' })])
    const writer = await database.pool.connect()
    try {
      await writer.query('BEGIN')
      await writer.query('SELECT 1 FROM master_cv WHERE consultant_id = $1 FOR UPDATE', [id])
      let answered = false
      const dismissal = users.commercial
        .patch(`/missions/declared/${added?.mission?.id}`, { dismissed: true })
        .then((res) => {
          answered = true
          return res
        })
      await sleep(300)
      assert.equal(answered, false)
      await writer.query('COMMIT')
      assert.equal((await dismissal).status, 204)
    } finally {
      writer.release()
    }
    assert.deepEqual(await declaredOf(id), [])
  })

  test('la mission créée reprend la place et les textes du consultant', async () => {
    const { id, read, save } = await newConsultant()
    const client = await newClient()
    const [added] = await save([
      typed({ client_id: client.id, team_context: 'Trois équipes' }, { skills: ['Vue.js'] }),
    ])
    const res = await users.commercial.post(`/missions/declared/${added?.mission?.id}/mission`, {
      client_id: client.id,
      project_name: 'Portail client',
      role: 'Développeuse front',
      start_on: '2025-01-15',
      planned_end_on: '2030-12-31',
      occupancy: 80,
    })
    assert.equal(res.status, 201, JSON.stringify(res.body))
    assert.equal(res.body.name, 'Portail client')
    assert.equal(res.body.start_on, '2025-01-15')
    assert.equal(res.body.missions[0].occupancy, 80)
    assert.equal(res.body.missions[0].planned_end_on, '2030-12-31')

    const { experiences } = (await read()).content
    assert.equal(experiences.length, 1)
    const [linked] = experiences
    assert.equal(linked?.mission?.id, res.body.missions[0].id)
    assert.equal(linked?.mission?.linked, true)
    assert.equal(linked?.title, 'Développeuse front')
    assert.equal(linked?.start_date, '2025-01-15')
    assert.equal(linked?.description, 'Refonte du portail.')
    assert.equal(linked?.mission?.team_context, 'Trois équipes')
    assert.deepEqual(linked?.skills, ['Vue.js'])
    assert.deepEqual(await declaredOf(id), [])
  })

  test('un client inconnu est créé avec son seul nom, ou tout est refusé', async () => {
    const { save } = await newConsultant()
    const name = unique('Nouveau client')
    const [added] = await save([typed({}, { company: name })])
    const path = `/missions/declared/${added?.mission?.id}/mission`
    const body = { client_id: null, project_name: 'Socle', role: 'Dev', start_on: '2025-01-01' }

    for (const invalid of [
      { ...body, project_name: undefined },
      { ...body, project_id: randomUUID() },
      { ...body, role: '' },
      { ...body, planned_end_on: '2024-01-01' },
    ]) {
      const refused = await users.commercial.post(path, invalid)
      assert.equal(refused.body.code, 'VALIDATION_ERROR', JSON.stringify(invalid))
    }
    const taken = await newClient()
    const project = await create('/projects', {
      client_id: taken.id,
      name: 'Déjà pris',
      start_on: '2024-01-01',
    })
    const mismatch = await users.commercial.post(path, {
      client_id: (await newClient()).id,
      project_id: project.id,
      role: 'Dev',
      start_on: '2025-01-01',
    })
    assert.equal(mismatch.body.code, 'PROJECT_INVALID_REFERENCE')

    const created = await users.commercial.post(path, body)
    assert.equal(created.status, 201, JSON.stringify(created.body))
    assert.equal(created.body.client_name, name)
    assert.equal((await users.commercial.post(path, body)).body.code, 'MISSION_NOT_FOUND')
  })

  test('un nom de client déjà pris annule toute la création', async () => {
    const { id, save } = await newConsultant()
    const client = await newClient()
    const [added] = await save([typed({}, { company: client.name })])
    const res = await users.commercial.post(`/missions/declared/${added?.mission?.id}/mission`, {
      client_id: null,
      project_name: 'Socle',
      role: 'Dev',
      start_on: '2025-01-01',
    })
    assert.equal(res.body.code, 'CLIENT_DUPLICATE')
    assert.equal((await declaredOf(id)).length, 1)
  })
})

describe('vue des missions', () => {
  test('elle donne les missions non terminées et les consultants actifs', async () => {
    const { id } = await newConsultant()
    const client = await newClient()
    const { project, mission } = await assign(id, client.id, { planned_end_on: '2030-01-31' })
    const ended = await assign(id, client.id, { actual_end_on: '2025-03-01' })
    for (const role of ['commercial', 'manager', 'admin'] as const) {
      const { body } = await users[role].get('/missions')
      assert.deepEqual(
        body.consultants.find((c: { id: string }) => c.id === id),
        { id, name: 'Camille Exemple', job_title: null },
      )
      assert.deepEqual(
        body.missions.filter((m: { consultant_id: string }) => m.consultant_id === id),
        [
          {
            id: mission.id,
            consultant_id: id,
            project_id: project.id,
            project_name: project.name,
            client_id: client.id,
            client_name: client.name,
            role: 'Product Owner',
            start_on: '2025-02-01',
            planned_end_on: '2030-01-31',
            actual_end_on: null,
            status: 'ongoing',
          },
        ],
      )
      assert.ok(!body.missions.some((m: { id: string }) => m.id === ended.mission.id))
    }
    await database.pool.query('UPDATE consultant SET active = false WHERE id = $1', [id])
    const { body } = await users.commercial.get('/missions')
    assert.ok(!body.consultants.some((c: { id: string }) => c.id === id))
    assert.ok(!body.missions.some((m: { consultant_id: string }) => m.consultant_id === id))
  })

  test('chaque route est réservée aux bons rôles', async () => {
    const readers: UserRole[] = ['commercial', 'manager', 'admin']
    const writers: UserRole[] = ['commercial', 'admin']
    for (const role of USER_ROLES) {
      const read = await users[role].get('/missions')
      assert.equal(read.status, readers.includes(role) ? 200 : 403, role)
      const path = `/missions/declared/${randomUUID()}`
      const attempts = [
        await users[role].get('/missions/declared'),
        await users[role].patch(path, { dismissed: true }),
        await users[role].post(`${path}/mission`, {
          client_id: null,
          project_name: 'P',
          role: 'R',
          start_on: '2025-01-01',
        }),
      ]
      for (const res of attempts) {
        assert.equal(res.status === 403, !writers.includes(role), role)
      }
    }
  })
})
