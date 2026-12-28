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
let admin: ApiClient
let hr: ApiClient
let consultant: ApiClient
let consultantId: string

/** Skills waiting for HR, by name. */
const toReview = async () => {
  const res = await hr.get('/skills/to-review')
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return res.body as {
    id: string
    name: string
    author_name: string | null
    author_consultant_id: string | null
  }[]
}

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'rh@example.com', ['hr'])
  server = await startTestServer()
  admin = await signIn(server.api, 'admin@example.com')
  hr = await signIn(server.api, 'rh@example.com')
  const created = await admin.post('/users', {
    email: 'camille@example.com',
    roles: ['consultant'],
    first_name: 'Camille',
    last_name: 'Exemple',
  })
  consultantId = created.body.consultant_id
  const provisional = await signIn(
    server.api,
    'camille@example.com',
    created.body.temporary_password,
  )
  const changed = await provisional.patch('/auth/me/password', {
    current_password: created.body.temporary_password,
    new_password: 'Autre-Mdp-2027',
  })
  consultant = server.api.as(changed.session!)
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('compétences créées par un consultant', () => {
  test('une compétence créée depuis la recherche est à vérifier, avec son auteur et sa catégorie', async () => {
    const category = await hr.post('/skill-categories', { name: 'Langages' })
    const res = await consultant.post('/skills/resolve', {
      name: 'Zig',
      category_id: category.body.id,
    })
    assert.equal(res.status, 201, JSON.stringify(res.body))
    assert.equal(res.body.needs_review, true)
    assert.equal(res.body.category, 'Langages')
    assert.ok(!('author_name' in res.body))
    const [entry] = await toReview()
    assert.deepEqual(
      [entry?.name, entry?.author_name, entry?.author_consultant_id],
      ['Zig', 'Camille Exemple', consultantId],
    )
  })

  test('un nom inconnu enregistré dans un CV l’est aussi', async () => {
    const read = await consultant.get(`/consultants/${consultantId}/cv`)
    const res = await consultant.put(`/consultants/${consultantId}/cv`, {
      updated_at: read.body.updated_at,
      content: {
        summary: '',
        skills: [{ name: 'Gleam', level: 3, years: 1 }],
        experiences: [],
        sectors: [],
        interests: '',
      },
    })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.ok((await toReview()).some((entry) => entry.name === 'Gleam'))
  })

  test('une compétence créée par les RH ne l’est pas', async () => {
    const res = await hr.post('/skills/resolve', { name: 'Nim' })
    assert.equal(res.body.needs_review, false)
  })

  test('les RH la valident en l’enregistrant, ou la fusionnent', async () => {
    const [first, second] = await toReview()
    const validated = await hr.patch(`/skills/${first!.id}`, { needs_review: false })
    assert.equal(validated.status, 200, JSON.stringify(validated.body))
    const kept = await hr.post('/skills', { name: 'Gleam (BEAM)' })
    await hr.post(`/skills/${second!.id}/merge`, { target_id: kept.body.id })
    assert.deepEqual(await toReview(), [])
  })

  test('la liste des compétences à vérifier est réservée à qui gère les référentiels', async () => {
    assert.equal((await consultant.get('/skills/to-review')).status, 403)
  })
})
