/** Steps on the shares of every version and on the access requests: both lists are common to the whole stack. */
import { Then, When } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import type { CvipWorld } from '../support/world.ts'

/** Request of the last response made with this address, if any: other scenarios have theirs in the same list. */
const requestOf = (world: CvipWorld, email: string) =>
  (world.response.body as { id: string; email: string }[]).find(
    (request) => request.email === world.fill(email).toLowerCase(),
  )

When(
  'je retiens le partage de {string} sous le nom {string}',
  async function (this: CvipWorld, email: string, name: string) {
    this.response = await this.call('GET', `/shares?q=${encodeURIComponent(this.fill(email))}`)
    const { items } = this.response.body as { items: Record<string, unknown>[] }
    assert.equal(items.length, 1)
    // With the links given when it was created.
    this.items.set(name, { ...items[0], ...this.items.get(name) })
  },
)

When(
  'je retiens la demande de {string} sous le nom {string}',
  async function (this: CvipWorld, email: string, name: string) {
    this.response = await this.call('GET', '/access-requests')
    const request = requestOf(this, email)
    assert.ok(request, `Une demande de « ${this.fill(email)} » est attendue`)
    this.items.set(name, { ...request })
  },
)

Then(
  'aucune demande de {string} n’attend de réponse',
  async function (this: CvipWorld, email: string) {
    this.response = await this.call('GET', '/access-requests')
    assert.equal(this.response.status, 200)
    assert.equal(requestOf(this, email), undefined)
  },
)

Then('{int} partage(s) est/sont trouvé(s)', function (this: CvipWorld, count: number) {
  const { items, total } = this.response.body as { items: unknown[]; total: number }
  assert.deepEqual([items.length, total], [count, count])
})
