/** Steps specific to the list of consultants. */
import { Then } from '@cucumber/cucumber'
import type { DataTable } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import type { CvipWorld } from '../support/world.ts'

/** Skills listed for the consultant of a created account, found by its `consultant_id`. */
function listedSkills(world: CvipWorld, name: string): unknown {
  assert.ok(Array.isArray(world.response.body), 'Une liste est attendue')
  const consultantId = world.items.get(name)?.consultant_id
  const consultant = (world.response.body as { id: string; skills: unknown }[]).find(
    (item) => item.id === consultantId,
  )
  assert.ok(consultant, `Le consultant « ${name} » devrait être dans la liste`)
  return consultant.skills
}

Then(
  'dans la liste, le consultant {string} a pour compétences, dans l’ordre :',
  function (this: CvipWorld, name: string, table: DataTable) {
    assert.deepEqual(
      listedSkills(this, name),
      table.raw().map(([skill]) => this.fill(skill ?? '')),
    )
  },
)

Then(
  'dans la liste, le consultant {string} n’a aucune compétence',
  function (this: CvipWorld, name: string) {
    assert.deepEqual(listedSkills(this, name), [])
  },
)

Then('les villes proposées contiennent {string}', function (this: CvipWorld, city: string) {
  const { status, body } = this.response
  assert.equal(status, 200, JSON.stringify(body))
  assert.ok(
    Array.isArray(body) && body.includes(this.fill(city)),
    `« ${city} » devrait être proposée`,
  )
})
