/** Steps shared by all features: generic requests, item creation and assertions. */
import { Given, Then, When } from '@cucumber/cucumber'
import type { DataTable } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import { fieldOf } from '../support/world.ts'
import type { CvipWorld } from '../support/world.ts'

/** Items of a response that must be a JSON array, or a page whose `items` are one. */
function listOf(world: CvipWorld): Record<string, unknown>[] {
  const { body } = world.response
  const items = Array.isArray(body) ? body : (body as { items?: unknown } | null)?.items
  assert.ok(Array.isArray(items), `Une liste est attendue : ${JSON.stringify(body)}`)
  return items as Record<string, unknown>[]
}

Given(
  "l'élément {string} est créé sur {string} avec le corps :",
  async function (this: CvipWorld, name: string, path: string, docString: string) {
    const response = await this.call('POST', this.fill(path), {
      body: JSON.parse(this.fill(docString)),
    })
    assert.equal(response.status, 201, JSON.stringify(response.body))
    this.items.set(name, response.body as Record<string, unknown>)
  },
)

When('je lis {string}', async function (this: CvipWorld, path: string) {
  this.response = await this.call('GET', this.fill(path))
})

When(
  'j’envoie une requête {word} sur {string}',
  async function (this: CvipWorld, method: string, path: string) {
    this.response = await this.call(method, this.fill(path))
  },
)

When(
  'j’envoie une requête {word} sur {string} avec le corps :',
  async function (this: CvipWorld, method: string, path: string, docString: string) {
    this.response = await this.call(method, this.fill(path), {
      body: JSON.parse(this.fill(docString)),
    })
  },
)

// The date of the CV just read goes with the save, as the application sends it: an older one is refused.
When(
  'j’enregistre le CV maître sur {string} avec le corps :',
  async function (this: CvipWorld, path: string, docString: string) {
    const route = this.fill(path)
    const read = await this.call('GET', route)
    this.response = await this.call('PUT', route, {
      body: {
        ...(JSON.parse(this.fill(docString)) as object),
        updated_at: fieldOf(read.body, 'updated_at'),
      },
    })
  },
)

When(
  'j’envoie une requête {word} sur {string} avec le corps brut {string}',
  async function (this: CvipWorld, method: string, path: string, raw: string) {
    this.response = await this.call(method, this.fill(path), { rawBody: raw })
  },
)

When('je mémorise la réponse sous le nom {string}', function (this: CvipWorld, name: string) {
  this.items.set(name, this.response.body as Record<string, unknown>)
})

Then('je reçois le statut {int}', function (this: CvipWorld, status: number) {
  assert.equal(this.response.status, status, JSON.stringify(this.response.body))
})

Then(
  'je reçois l’erreur {string} avec le statut {int}',
  function (this: CvipWorld, code: string, status: number) {
    assert.equal(this.response.status, status, JSON.stringify(this.response.body))
    assert.equal(fieldOf(this.response.body, 'code'), code)
    assert.equal(typeof fieldOf(this.response.body, 'message'), 'string')
  },
)

Then(
  'le champ {string} vaut {string}',
  function (this: CvipWorld, field: string, expected: string) {
    assert.equal(String(fieldOf(this.response.body, field)), this.fill(expected))
  },
)

Then('le champ {string} est renseigné', function (this: CvipWorld, field: string) {
  const value = fieldOf(this.response.body, field)
  assert.ok(
    value !== undefined && value !== null && value !== '',
    `« ${field} » devrait être renseigné`,
  )
})

Then(
  'le champ {string} contient {string}',
  function (this: CvipWorld, field: string, expected: string) {
    const value = fieldOf(this.response.body, field)
    assert.ok(Array.isArray(value), `Une liste est attendue dans « ${field} »`)
    assert.ok(value.includes(this.fill(expected)), `« ${expected} » devrait être dans « ${field} »`)
  },
)

Then(
  'le champ {string} ne contient pas {string}',
  function (this: CvipWorld, field: string, expected: string) {
    const value = fieldOf(this.response.body, field)
    assert.ok(Array.isArray(value), `Une liste est attendue dans « ${field} »`)
    assert.ok(
      !value.includes(this.fill(expected)),
      `« ${expected} » ne devrait pas être dans « ${field} »`,
    )
  },
)

Then(
  'le champ {string} vaut l’identifiant de {string}',
  function (this: CvipWorld, field: string, name: string) {
    assert.equal(fieldOf(this.response.body, field), this.idOf(name))
  },
)

Then('la liste est vide', function (this: CvipWorld) {
  assert.deepEqual(listOf(this), [])
})

Then('la liste contient {int} élément(s)', function (this: CvipWorld, count: number) {
  assert.equal(listOf(this).length, count)
})

Then('la liste contient {string}', function (this: CvipWorld, name: string) {
  assert.ok(
    listOf(this).some((item) => item.id === this.idOf(name)),
    `« ${name} » devrait être dans la liste`,
  )
})

Then('la liste ne contient pas {string}', function (this: CvipWorld, name: string) {
  assert.ok(
    !listOf(this).some((item) => item.id === this.idOf(name)),
    `« ${name} » ne devrait pas être dans la liste`,
  )
})

Then(
  'les valeurs du champ {string} de la liste sont, dans l’ordre :',
  function (this: CvipWorld, field: string, table: DataTable) {
    const expected = table.raw().map(([value]) => this.fill(value ?? ''))
    assert.deepEqual(
      listOf(this).map((item) => String(item[field])),
      expected,
    )
  },
)

Then(
  'dans la liste, {string} a pour {string} la valeur {string}',
  function (this: CvipWorld, name: string, field: string, expected: string) {
    const item = listOf(this).find((candidate) => candidate.id === this.idOf(name))
    assert.ok(item, `« ${name} » devrait être dans la liste`)
    assert.equal(String(item[field]), this.fill(expected))
  },
)

Then('la réponse contient le texte {string}', function (this: CvipWorld, text: string) {
  assert.equal(typeof this.response.body, 'string', 'Une réponse en texte est attendue')
  assert.ok(
    (this.response.body as string).includes(this.fill(text)),
    `La réponse devrait contenir « ${text} »`,
  )
})
