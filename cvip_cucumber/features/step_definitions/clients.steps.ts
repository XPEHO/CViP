/** Steps of the clients feature: checks on the sheet of a client. */
import { Then } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import { fieldOf } from '../support/world.ts'
import type { CvipWorld } from '../support/world.ts'

Then('la fiche compte {int} contact(s)', function (this: CvipWorld, count: number) {
  const contacts = fieldOf(this.response.body, 'contacts')
  assert.ok(Array.isArray(contacts), `Une liste est attendue dans « contacts »`)
  assert.equal(contacts.length, count)
})
