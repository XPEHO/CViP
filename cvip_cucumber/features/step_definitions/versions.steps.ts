/** Steps on the content of a CV in the last response: a commercial version, or the master CV. */
import { Then } from '@cucumber/cucumber'
import type { DataTable } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import type { CvipWorld } from '../support/world.ts'

/** Content of the version returned by the last response. */
interface VersionContent {
  job_title: string
  summary: string
  ai_expertise: string
  skills: { name: string; category: string | null; key?: boolean; featured?: boolean }[]
  experiences: { company: string; kind: string }[]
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

/** Checks the job title of the CV in the last response. */
function assertJobTitle(this: CvipWorld, title: string): void {
  assert.equal(contentOf(this).job_title, this.fill(title))
}

Then('la version a pour titre {string}', assertJobTitle)
Then('le CV a pour titre {string}', assertJobTitle)

/** Checks the names of the skills of the last response that carry `mark`, in their order. */
function assertMarkedSkills(world: CvipWorld, mark: 'key' | 'featured', table: DataTable): void {
  const marked = contentOf(world).skills.filter((skill) => skill[mark] === true)
  assert.deepEqual(
    marked.map((skill) => skill.name),
    valuesOf(world, table),
  )
}

Then(
  'les compétences mises en avant de la version sont :',
  function (this: CvipWorld, table: DataTable) {
    assertMarkedSkills(this, 'featured', table)
  },
)

Then('aucune compétence du CV n’est mise en avant', function (this: CvipWorld) {
  assert.deepEqual(
    contentOf(this).skills.filter((skill) => skill.featured !== undefined),
    [],
  )
})

Then('les compétences clés du CV sont :', function (this: CvipWorld, table: DataTable) {
  assertMarkedSkills(this, 'key', table)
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

Then('l’expertise IA de la version vaut {string}', function (this: CvipWorld, text: string) {
  assert.equal(contentOf(this).ai_expertise, this.fill(text))
})

Then(
  'les types des expériences de la version sont, dans l’ordre :',
  function (this: CvipWorld, table: DataTable) {
    assert.deepEqual(
      contentOf(this).experiences.map((experience) => experience.kind),
      valuesOf(this, table),
    )
  },
)

Then(
  'les catégories mises en avant de la version sont :',
  function (this: CvipWorld, table: DataTable) {
    const body = this.response.body as { layout?: { featured_categories: string[] } } | null
    assert.ok(body?.layout, 'Une version avec sa mise en page est attendue')
    assert.deepEqual(body.layout.featured_categories, valuesOf(this, table))
  },
)

Then('la synthèse de la version vaut {string}', function (this: CvipWorld, summary: string) {
  assert.equal(contentOf(this).summary, this.fill(summary))
})

Then(
  'les catégories des compétences de la version sont, dans l’ordre :',
  function (this: CvipWorld, table: DataTable) {
    assert.deepEqual(
      contentOf(this).skills.map((skill) => [skill.name, skill.category ?? '']),
      table.raw().map(([name, category]) => [this.fill(name ?? ''), category ?? '']),
    )
  },
)

Then(
  /^la version (est|n’est plus) en écart avec le CV maître$/,
  function (this: CvipWorld, state: string) {
    const body = this.response.body as { outdated?: boolean } | null
    assert.equal(body?.outdated, state === 'est')
  },
)

/** Differences returned by the last response: sections, each with its entries. */
interface VersionDiffBody {
  sections: {
    section: string
    entries: {
      kind: string
      changes?: { field: string; before: string | null; after: string | null }[]
    }[]
  }[]
}

Then(
  'la rubrique {string} des écarts a un élément {string} où la version a {string} et le CV maître {string}',
  function (this: CvipWorld, section: string, kind: string, before: string, after: string) {
    const body = this.response.body as VersionDiffBody
    const entry = body.sections.find((s) => s.section === section)?.entries[0]
    assert.equal(entry?.kind, kind, JSON.stringify(body))
    assert.equal(entry?.changes?.[0]?.before, this.fill(before))
    assert.equal(entry?.changes?.[0]?.after, this.fill(after))
  },
)
