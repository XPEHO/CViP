import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { CvContent, CvExperience, CvSkill } from 'cvip_cv_render/document'
import { diffVersion } from './version-diff.ts'

/** Skill without version flags. */
const skill = (name: string, values: Partial<CvSkill> = {}): CvSkill => ({
  name,
  category: null,
  level: 3,
  years: 2,
  ...values,
})

/** Mission of the given company and start date. */
const experience = (
  company: string,
  startDate: string,
  values: Partial<CvExperience> = {},
): CvExperience => ({
  kind: 'mission',
  company,
  title: 'Développeuse',
  startDate,
  endDate: null,
  description: '',
  skills: [],
  ...values,
})

/** CV content with the given values. */
const content = (values: Partial<CvContent> = {}): CvContent => ({
  firstName: 'Camille',
  lastName: 'Exemple',
  jobTitle: 'Développeuse',
  yearsOfExperience: 5,
  photoUrl: null,
  summary: 'Synthèse',
  aiExpertise: 'IA',
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: [],
  interests: '',
  ...values,
})

/** Differences of a version that kept what it was copied from, without their identifiers. */
const diffSince = (master: CvContent, source: CvContent, version: CvContent = source) =>
  diffVersion(master, { content: version, sourceContent: source }).map(({ section, entries }) => ({
    section,
    entries: entries.map(({ id, ...entry }) => {
      assert.match(id, /^[0-9a-f]{16}$/)
      return entry
    }),
  }))

describe('diffVersion', () => {
  test('ne renvoie rien quand le CV maître n’a pas changé, même si la version réécrit ses textes', () => {
    const master = content({
      skills: [skill('Vue')],
      experiences: [experience('Acme', '2020-01-01', { description: 'Texte du maître' })],
      sectors: ['Banque'],
    })
    const version = content({
      jobTitle: 'Tech lead',
      summary: 'Synthèse réécrite',
      skills: [skill('Vue')],
      experiences: [experience('Acme', '2020-01-01', { description: 'Texte réécrit' })],
      sectors: ['Finance'],
      interests: 'Escalade',
    })
    assert.deepEqual(diffSince(master, structuredClone(master), version), [])
  })

  test('un texte changé dans le CV maître donne la valeur de la version, puis celle du maître', () => {
    const source = content()
    const version = content({ summary: 'Synthèse réécrite' })
    assert.deepEqual(diffSince(content({ summary: 'Synthèse du maître' }), source, version), [
      {
        section: 'summary',
        entries: [
          {
            kind: 'modified',
            changes: [
              { field: 'summary', before: 'Synthèse réécrite', after: 'Synthèse du maître' },
            ],
          },
        ],
      },
    ])
  })

  test('un changement que la version porte déjà n’est pas un écart', () => {
    const master = content({ summary: 'Nouvelle', skills: [skill('Vue')], sectors: [] })
    const source = content({ sectors: ['Banque'] })
    const version = content({ summary: 'Nouvelle', skills: [skill('Vue')] })
    assert.deepEqual(diffSince(master, source, version), [])
  })

  test('seuls les champs changés dans le CV maître comptent, pas ceux réécrits dans la version', () => {
    const source = content({
      experiences: [experience('Acme', '2020-01-01', { description: 'Texte du maître' })],
    })
    const master = content({
      experiences: [
        experience('Acme', '2020-01-01', { description: 'Texte du maître', endDate: '2022-01-01' }),
      ],
    })
    const version = content({
      experiences: [experience('Acme', '2020-01-01', { description: 'Texte réécrit' })],
    })
    assert.deepEqual(diffSince(master, source, version)[0]?.entries, [
      {
        kind: 'modified',
        name: 'Acme',
        startDate: '2020-01-01',
        changes: [{ field: 'endDate', before: null, after: '2022-01-01' }],
      },
    ])
  })

  test('ignore le masquage et l’ordre, qui sont des choix de la version', () => {
    const source = content({
      skills: [skill('Vue'), skill('Node')],
      experiences: [experience('Acme', '2020-01-01')],
    })
    const master = { ...source, skills: [skill('Node'), skill('Vue')] }
    const version = content({
      skills: [skill('Vue', { hidden: true }), skill('Node')],
      experiences: [experience('Acme', '2020-01-01', { hidden: true })],
    })
    assert.deepEqual(diffSince(master, source, version), [])
  })

  test('une compétence que seul le maître a est ajoutée, celle qu’il n’a plus est supprimée', () => {
    const [skills] = diffSince(
      content({ skills: [skill('Vue'), skill('Node')] }),
      content({ skills: [skill('Vue'), skill('PHP')] }),
    )
    assert.equal(skills?.section, 'skills')
    assert.deepEqual(
      skills?.entries.map((entry) => [entry.kind, entry.name]),
      [
        ['added', 'Node'],
        ['removed', 'PHP'],
      ],
    )
  })

  test('ce que la version a retiré ou ajouté d’elle-même n’est pas un écart', () => {
    const source = content({ sectors: ['Banque', 'Assurance'] })
    const version = content({ sectors: ['Banque', 'Finance'] })
    assert.deepEqual(diffSince(structuredClone(source), source, version), [])
    // Dropped by the master CV too, after the version already dropped it.
    assert.deepEqual(diffSince(content({ sectors: ['Banque'] }), source, version), [])
  })

  test('donne les champs renseignés d’un élément ajouté ou supprimé', () => {
    const sections = diffSince(
      content({
        skills: [skill('Node', { category: 'Back-end', level: 4, years: null })],
        experiences: [experience('Neuve', '2023-01-01', { title: 'Architecte' })],
        sectors: ['Banque'],
      }),
      content({ skills: [skill('PHP', { years: 8 })] }),
    )
    const entry = (id: string) => sections.find((s) => s.section === id)?.entries
    assert.deepEqual(entry('skills')?.[0]?.details, [
      { field: 'category', value: 'Back-end' },
      { field: 'level', value: '4' },
    ])
    assert.deepEqual(entry('skills')?.[1]?.details, [
      { field: 'level', value: '3' },
      { field: 'years', value: '8' },
    ])
    assert.deepEqual(entry('experiences')?.[0]?.details, [{ field: 'title', value: 'Architecte' }])
    // A sector has nothing but its name.
    assert.equal(entry('sectors')?.[0]?.details, undefined)
  })

  test('une compétence renommée ou recatégorisée dans le référentiel est modifiée', () => {
    const [skills] = diffSince(
      content({ skills: [skill('Vue', { category: 'Frontend', level: 4 })] }),
      content({ skills: [skill('vue')] }),
    )
    assert.deepEqual(skills?.entries, [
      {
        kind: 'modified',
        name: 'Vue',
        changes: [
          { field: 'name', before: 'vue', after: 'Vue' },
          { field: 'category', before: null, after: 'Frontend' },
          { field: 'level', before: '3', after: '4' },
        ],
      },
    ])
  })

  test('apparie les expériences par type, entreprise et date de début', () => {
    const [section] = diffSince(
      content({
        experiences: [
          experience('Acme', '2020-01-01', { title: 'Architecte', endDate: '2022-01-01' }),
          experience('Neuve', '2023-01-01'),
        ],
      }),
      content({
        experiences: [experience('Acme', '2020-01-01'), experience('Ancienne', '2018-01-01')],
      }),
    )
    assert.equal(section?.section, 'experiences')
    assert.deepEqual(
      section?.entries.map((entry) => [entry.kind, entry.name, entry.startDate]),
      [
        ['modified', 'Acme', '2020-01-01'],
        ['added', 'Neuve', '2023-01-01'],
        ['removed', 'Ancienne', '2018-01-01'],
      ],
    )
    assert.deepEqual(section?.entries[0]?.changes, [
      { field: 'title', before: 'Développeuse', after: 'Architecte' },
      { field: 'endDate', before: null, after: '2022-01-01' },
    ])
  })

  test('compare identité, langues, formations, certifications, secteurs et centres d’intérêt', () => {
    const master = content({
      lastName: 'Nouveau',
      languages: [{ code: 'en', level: 'C1' }],
      education: [{ degree: 'Master', school: null, year: 2015 }],
      certifications: [{ title: 'ISTQB', organization: null, obtainedOn: null, expiresOn: null }],
      sectors: ['Banque'],
      interests: 'Escalade',
    })
    const sections = diffSince(master, content())
    assert.deepEqual(
      sections.map((section) => section.section),
      ['identity', 'languages', 'education', 'certifications', 'sectors', 'interests'],
    )
    assert.deepEqual(sections[0]?.entries[0]?.changes, [
      { field: 'lastName', before: 'Exemple', after: 'Nouveau' },
    ])
  })

  test('l’identifiant d’un écart suit ce que le CV maître a changé, pas ce que dit la version', () => {
    const source = content({ skills: [skill('Vue')] })
    /** Identifier of the only difference. */
    const idOf = (master: CvContent, version: CvContent = source) =>
      diffVersion(master, { content: version, sourceContent: source })[0]?.entries[0]?.id
    const master = content({ skills: [skill('Vue')], summary: 'A' })
    assert.equal(idOf(master), idOf(master, content({ summary: 'Réécrite' })))
    assert.notEqual(idOf(master), idOf(content({ skills: [skill('Vue')], summary: 'B' })))
  })

  test('deux missions sans client mentionné, commencées le même jour, changent de place sans écart', () => {
    const missions = [
      experience('', '2024-01-01', { title: 'Architecte' }),
      experience('', '2024-01-01', { title: 'Testeuse' }),
    ]
    const source = content({ experiences: missions })
    assert.deepEqual(diffSince(content({ experiences: missions.toReversed() }), source), [])
  })
})
