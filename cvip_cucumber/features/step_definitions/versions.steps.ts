/** Steps on the content of a CV in the last response: a commercial version, or the master CV. */
import { Then } from '@cucumber/cucumber'
import type { DataTable } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import type { CvipWorld } from '../support/world.ts'

/** Content of the version returned by the last response. */
interface VersionContent {
  job_title: string
  skills: { name: string; featured?: boolean }[]
  experiences: { company: string }[]
}

/** Content of the version in the last response. */
function contentOf(world: CvipWorld): VersionContent {
  const body = world.response.body as { content?: VersionContent } | null
  assert.ok(body?.content, 'Une version avec son contenu est attendue')
  return body.content
}

/** Values of the first column of a table, placeholders filled. */
const valuesOf = (world: CvipWorld, table: DataTable): string[] =>
  table.raw().map(([value]) => world.fill(value ?? ''))

Then('la version a pour titre {string}', function (this: CvipWorld, title: string) {
  assert.equal(contentOf(this).job_title, this.fill(title))
})

Then(
  'les compétences mises en avant de la version sont :',
  function (this: CvipWorld, table: DataTable) {
    const featured = contentOf(this).skills.filter((skill) => skill.featured === true)
    assert.deepEqual(
      featured.map((skill) => skill.name),
      valuesOf(this, table),
    )
  },
)

Then('aucune compétence du CV n’est mise en avant', function (this: CvipWorld) {
  assert.deepEqual(
    contentOf(this).skills.filter((skill) => skill.featured !== undefined),
    [],
  )
})

Then(
  'les expériences de la version sont, dans l’ordre :',
  function (this: CvipWorld, table: DataTable) {
    assert.deepEqual(
      contentOf(this).experiences.map((experience) => experience.company),
      valuesOf(this, table),
    )
  },
)
