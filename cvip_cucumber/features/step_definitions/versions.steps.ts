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
  skills: { name: string; category: string | null }[]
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

Then(
  'les compétences de la version sont, dans l’ordre :',
  function (this: CvipWorld, table: DataTable) {
    assert.deepEqual(
      contentOf(this).skills.map((skill) => skill.name),
      valuesOf(this, table),
    )
  },
)

Then('la version est préparée pour le client {string}', function (this: CvipWorld, name: string) {
  const body = this.response.body as { client?: { name: string } | null } | null
  assert.equal(body?.client?.name, this.fill(name))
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
      table.raw().map(([name, category]) => [this.fill(name ?? ''), this.fill(category ?? '')]),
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
  'la rubrique {string} des écarts a un élément {string}',
  function (this: CvipWorld, section: string, kind: string) {
    const body = this.response.body as VersionDiffBody
    const kinds = body.sections.find((s) => s.section === section)?.entries.map((e) => e.kind)
    assert.deepEqual(kinds, [kind], JSON.stringify(body))
  },
)

Then(
  'la version a pour seule compétence {string}, masquée',
  function (this: CvipWorld, name: string) {
    const { content } = this.response.body as { content: { skills: unknown[] } }
    // Whole: the identifiers of the referential stay on the server.
    assert.deepEqual(content.skills, [
      { name: this.fill(name), category: null, level: 3, years: 2, hidden: true },
    ])
  },
)

Then(
  'l’expérience de la version chez {string} commence le {string} avec le texte {string}',
  function (this: CvipWorld, company: string, start: string, description: string) {
    const { content } = this.response.body as {
      content: { experiences: { company: string; start_date: string; description: string }[] }
    }
    assert.deepEqual(
      content.experiences.map((e) => [e.company, e.start_date, e.description]),
      [[company, start, description]],
    )
  },
)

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
