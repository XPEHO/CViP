import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { CvContent, CvExperience, CvSkill } from 'cvip_cv_render/document'
import { diffVersion } from './version-diff.ts'

const skill = (name: string, values: Partial<CvSkill> = {}): CvSkill => ({
  name,
  category: null,
  level: 3,
  years: 2,
  ...values,
})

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

describe('diffVersion', () => {
  test('ne renvoie rien quand la version égale le CV maître', () => {
    const cv = content({ skills: [skill('Vue')], experiences: [experience('Acme', '2020-01-01')] })
    assert.deepEqual(diffVersion(cv, structuredClone(cv)), [])
  })

  test('prend le CV maître pour source : texte réécrit dans la version = écart', () => {
    const master = content({ summary: 'Synthèse du maître' })
    const version = content({ summary: 'Synthèse réécrite' })
    assert.deepEqual(diffVersion(master, version), [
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

  test('ignore le masquage et la mise en avant, qui sont des choix de la version', () => {
    const master = content({
      skills: [skill('Vue')],
      experiences: [experience('Acme', '2020-01-01')],
    })
    const version = content({
      skills: [skill('Vue', { hidden: true, featured: true })],
      experiences: [experience('Acme', '2020-01-01', { hidden: true })],
    })
    assert.deepEqual(diffVersion(master, version), [])
  })

  test('une compétence marquée « clé » sur le maître depuis la copie est un écart', () => {
    const master = content({ skills: [skill('Vue', { key: true })] })
    const version = content({ skills: [skill('Vue')] })
    assert.deepEqual(diffVersion(master, version), [
      {
        section: 'skills',
        entries: [
          {
            kind: 'modified',
            name: 'Vue',
            changes: [{ field: 'key', before: null, after: 'Oui' }],
          },
        ],
      },
    ])
  })

  test('une compétence que seul le maître a est ajoutée, celle qu’il n’a plus est supprimée', () => {
    const master = content({ skills: [skill('Vue'), skill('Node')] })
    const version = content({ skills: [skill('Vue'), skill('PHP')] })
    const [skills] = diffVersion(master, version)
    assert.equal(skills?.section, 'skills')
    assert.deepEqual(
      skills?.entries.map((entry) => [entry.kind, entry.name]),
      [
        ['added', 'Node'],
        ['removed', 'PHP'],
      ],
    )
  })

  test('donne les champs renseignés d’un élément ajouté ou supprimé', () => {
    const master = content({
      skills: [skill('Node', { category: 'Back-end', level: 4, years: null })],
      experiences: [experience('Neuve', '2023-01-01', { title: 'Architecte' })],
      sectors: ['Banque'],
    })
    const version = content({ skills: [skill('PHP', { years: 8 })] })
    const sections = diffVersion(master, version)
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
    const master = content({ skills: [skill('Vue', { category: 'Frontend', level: 4 })] })
    const version = content({ skills: [skill('vue ', { category: null, level: 3 })] })
    const [skills] = diffVersion(master, version)
    assert.deepEqual(skills?.entries, [
      {
        kind: 'modified',
        name: 'Vue',
        changes: [
          { field: 'category', before: null, after: 'Frontend' },
          { field: 'level', before: '3', after: '4' },
        ],
      },
    ])
  })

  test('apparie les expériences par type, entreprise et date de début', () => {
    const master = content({
      experiences: [
        experience('Acme', '2020-01-01', { title: 'Architecte', endDate: '2022-01-01' }),
        experience('Neuve', '2023-01-01'),
      ],
    })
    const version = content({
      experiences: [experience('ACME', '2020-01-01'), experience('Ancienne', '2018-01-01')],
    })
    const [section] = diffVersion(master, version)
    assert.equal(section?.section, 'experiences')
    assert.deepEqual(
      section?.entries.map((entry) => [entry.kind, entry.name]),
      [
        ['modified', 'Acme (2020-01-01)'],
        ['added', 'Neuve (2023-01-01)'],
        ['removed', 'Ancienne (2018-01-01)'],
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
    const sections = diffVersion(master, content())
    assert.deepEqual(
      sections.map((section) => section.section),
      ['identity', 'languages', 'education', 'certifications', 'sectors', 'interests'],
    )
    assert.deepEqual(sections[0]?.entries[0]?.changes, [
      { field: 'lastName', before: 'Exemple', after: 'Nouveau' },
    ])
  })
})
