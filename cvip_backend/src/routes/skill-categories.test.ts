import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAccount,
  insertConsultant,
  migrate,
  migrateBefore,
  signIn,
  startTestDatabase,
  startTestServer,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'

let database: TestDatabase
let server: TestServer
let hr: ApiClient
let sales: ApiClient

/** Creates a category through the API. */
const category = async (name: string, values: object = {}) => {
  const res = await hr.post('/skill-categories', { name, ...values })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body as { id: string; name: string }
}

/** Creates a skill in a category, or in none. */
const skill = async (name: string, categoryId: string | null = null) => {
  const res = await hr.post('/skills', { name, category_id: categoryId })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body as { id: string; category: string | null; category_id: string | null }
}

/** Categories by name, with their number of skills. */
const listed = async () =>
  (await sales.get('/skill-categories')).body as {
    id: string
    name: string
    name_en: string | null
    skill_count: number
  }[]

before(async () => {
  database = await startTestDatabase()
  // Skills saved while the category was free text, then the migration runs on them.
  await migrateBefore(database.url, '1798600000000_skill-categories')
  await database.pool.query(
    `INSERT INTO skill (name, category) VALUES
       ('Avant A', 'Data et BI'), ('Avant B', 'data  et bi '), ('Avant C', 'Data et BI'),
       ('Avant D', 'Cloud'), ('Avant E', NULL), ('Avant F', '   '),
       ('Avant G', E'\\t'), ('Avant H', E' \\t\\n '), ('Avant I', E'\\tCloud\\t')`,
  )
  await migrate(database.url, 'up')
  await createAccount(database, 'rh@example.com', ['hr'])
  await createAccount(database, 'commercial@example.com', ['commercial'])
  server = await startTestServer()
  hr = await signIn(server.api, 'rh@example.com')
  sales = await signIn(server.api, 'commercial@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('reprise des catégories saisies en texte', () => {
  test('crée une catégorie par nom, sans distinguer majuscules et espaces', async () => {
    assert.deepEqual(
      (await listed()).map(({ name, skill_count }) => [name, skill_count]),
      [
        ['Cloud', 2],
        ['Data et BI', 3],
      ],
    )
    const { rows } = await database.pool.query<{ name: string; category_id: string | null }>(
      `SELECT name, category_id FROM skill WHERE name IN ('Avant E', 'Avant F', 'Avant G', 'Avant H')`,
    )
    assert.deepEqual(
      rows.map((row) => row.category_id),
      [null, null, null, null],
    )
  })

  test('le retour en arrière rend son texte à chaque compétence', async () => {
    await migrateBefore(database.url, '1798600000000_skill-categories')
    const { rows } = await database.pool.query<{ category: string | null }>(
      `SELECT category FROM skill WHERE name LIKE 'Avant%' ORDER BY name`,
    )
    assert.deepEqual(
      rows.map((row) => row.category),
      ['Data et BI', 'Data et BI', 'Data et BI', 'Cloud', null, null, null, null, 'Cloud'],
    )
    await migrate(database.url, 'up')
  })
})

describe('catégories de compétences', () => {
  test('tout utilisateur connecté les lit, les RH les écrivent', async () => {
    assert.equal((await sales.get('/skill-categories')).status, 200)
    assert.equal((await sales.post('/skill-categories', { name: 'Refusée' })).status, 403)
    const created = await category('  Méthodes   agiles ', { name_en: 'Agile' })
    assert.equal(created.name, 'Méthodes agiles')
    const twice = await hr.post('/skill-categories', { name: 'méthodes agiles' })
    assert.equal(twice.body.code, 'SKILL_CATEGORY_DUPLICATE')
  })

  test('renommer une catégorie renomme celle de ses compétences', async () => {
    const front = await category('Front')
    const created = await skill('Svelte', front.id)
    assert.equal(created.category, 'Front')
    const res = await hr.patch(`/skill-categories/${front.id}`, { name: 'Web' })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.equal((await sales.get(`/skills/${created.id}`)).body.category, 'Web')
  })

  test('leur ordre se change d’un bloc', async () => {
    const ids = (await listed()).map((item) => item.id).reverse()
    assert.equal((await hr.put('/skill-categories/order', { ids })).status, 200)
    assert.deepEqual(
      (await listed()).map((item) => item.id),
      ids,
    )
    const partial = await hr.put('/skill-categories/order', { ids: ids.slice(1) })
    assert.equal(partial.status, 400)
  })

  test('une fusion déplace les compétences et supprime la catégorie fusionnée', async () => {
    const source = await category('Bases')
    const target = await category('Stockage')
    const moved = await skill('Cassandra', source.id)
    const res = await hr.post(`/skill-categories/${source.id}/merge`, { target_id: target.id })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.equal((await sales.get(`/skills/${moved.id}`)).body.category, 'Stockage')
    assert.ok(!(await listed()).some((item) => item.id === source.id))
  })

  test('seule une catégorie vide se supprime', async () => {
    const full = await category('Pleine')
    await skill('Occupante', full.id)
    const refused = await hr.delete(`/skill-categories/${full.id}`)
    assert.equal(refused.status, 409)
    assert.equal(refused.body.code, 'SKILL_CATEGORY_NOT_EMPTY')
    const empty = await category('Vide')
    assert.equal((await hr.delete(`/skill-categories/${empty.id}`)).status, 204)
    assert.equal((await hr.delete(`/skill-categories/${empty.id}`)).status, 404)
  })

  test('plusieurs compétences changent de catégorie à la fois', async () => {
    const target = await category('Outils')
    const first = await skill('Terraform')
    const second = await skill('Ansible')
    const res = await hr.put('/skills/category', {
      ids: [first.id, second.id],
      category_id: target.id,
    })
    assert.equal(res.status, 204, JSON.stringify(res.body))
    assert.equal((await sales.get(`/skills/${second.id}`)).body.category, 'Outils')
    assert.equal((await listed()).find((item) => item.id === target.id)?.skill_count, 2)
  })
})

describe('catégories sur une version de CV', () => {
  test('la tuile suit sa catégorie renommée, reprise et enregistrée écart par écart', async () => {
    const back = await category('Arrière')
    await skill('Tuile Java', back.id)
    await skill('Tuile Kotlin', back.id)
    const consultantId = await insertConsultant(database, 'tuile@example.com')
    await createAccount(database, 'tuile@example.com', ['consultant'], consultantId)
    const consultant = await signIn(server.api, 'tuile@example.com')
    const master = (await consultant.get(`/consultants/${consultantId}/cv`)).body
    const saved = await consultant.put(`/consultants/${consultantId}/cv`, {
      updated_at: master.updated_at,
      content: {
        ...master.content,
        skills: ['Tuile Java', 'Tuile Kotlin'].map((name) => ({ name, level: 3, years: 2 })),
      },
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))

    const created = await sales.post(`/consultants/${consultantId}/versions`, { name: 'Tuile' })
    const path = `/versions/${created.body.id}`
    const tiled = await sales.patch(path, {
      layout: { ...created.body.layout, featured_categories: ['Arrière'] },
    })
    assert.equal(tiled.status, 200, JSON.stringify(tiled.body))
    assert.equal(JSON.stringify(tiled.body.content).includes('categoryId'), false)
    await hr.patch(`/skill-categories/${back.id}`, { name: 'Serveur' })

    let draft = { content: tiled.body.content, layout: tiled.body.layout }
    for (let round = 0; round < 2; round++) {
      const diff = (await sales.get(`${path}/diff`)).body
      const [gap] = diff.sections.flatMap(
        (section: { entries: { id: string }[] }) => section.entries,
      )
      const taken = await sales.post(`${path}/resync`, { ...draft, take: [gap.id] })
      assert.equal(taken.status, 200, JSON.stringify(taken.body))
      assert.deepEqual(taken.body.removed_featured_categories, [])
      draft = { content: taken.body.content, layout: taken.body.layout }
      const written = await sales.patch(path, { ...draft, settled_gaps: [gap.id] })
      assert.equal(written.status, 200, JSON.stringify(written.body))
    }
    assert.deepEqual(draft.layout.featured_categories, ['Serveur'])
  })
})
