import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { CvContent, CvExperience, CvLayout, CvSkill } from 'cvip_cv_render/document'
import { isOutdated, resyncVersion } from './version-resync.ts'

/** Skill without version flags. */
const skill = (
  name: string,
  category: string | null = null,
  level: number | null = 3,
): CvSkill => ({
  name,
  category,
  level,
  years: 2,
})

/** Experience of the given kind, company and start date. */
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

/** CV content with the given skills and experiences. */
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

const LAYOUT: CvLayout = {
  order: ['experience', 'summary'],
  hidden: ['interests'],
  featuredCategories: [],
  anonymized: true,
}

describe('resyncVersion', () => {
  test('reprend le contenu du CV maître et garde les textes réécrits et la mise en page', () => {
    const master = content({
      lastName: 'Nouveau',
      yearsOfExperience: 7,
      jobTitle: 'Architecte',
      summary: 'Synthèse du CV maître',
      aiExpertise: 'IA du CV maître',
      languages: [{ code: 'en', level: 'C1' }],
      education: [{ degree: 'Master', school: null, year: 2015 }],
      certifications: [
        { title: 'Certification', organization: null, obtainedOn: null, expiresOn: null },
      ],
      sectors: ['Banque'],
      interests: 'Escalade',
    })
    const version = content({
      jobTitle: 'Lead',
      summary: 'Synthèse réécrite',
      aiExpertise: 'IA réécrite',
    })

    const { content: merged, layout } = resyncVersion(master, { content: version, layout: LAYOUT })

    assert.deepEqual(merged, {
      ...master,
      jobTitle: 'Lead',
      summary: 'Synthèse réécrite',
      aiExpertise: 'IA réécrite',
    })
    assert.deepEqual(layout, LAYOUT)
  })

  test('reprend aussi le titre, la synthèse et l’expertise IA quand on le demande', () => {
    const master = content({ jobTitle: 'Architecte', summary: 'Maître', aiExpertise: 'IA maître' })
    const version = content({ jobTitle: 'Lead', summary: 'Réécrite', aiExpertise: 'IA réécrite' })

    const { content: merged } = resyncVersion(
      master,
      { content: version, layout: LAYOUT },
      { includeTexts: true },
    )

    assert.equal(merged.jobTitle, 'Architecte')
    assert.equal(merged.summary, 'Maître')
    assert.equal(merged.aiExpertise, 'IA maître')
  })

  test('rapproche les compétences par nom : masquage et mise en avant gardés, nouvelles affichées, retirées supprimées', () => {
    const master = content({
      skills: [skill('Vue', 'Front-end', 4), skill('Node', 'Full-Stack'), skill('Go', 'Back-end')],
    })
    const version = content({
      skills: [
        { ...skill('vue'), featured: true },
        { ...skill('Node'), hidden: true },
        { ...skill('Cobol'), featured: true },
      ],
    })

    const { content: merged } = resyncVersion(master, { content: version, layout: LAYOUT })

    assert.deepEqual(merged.skills, [
      { ...skill('Vue', 'Front-end', 4), featured: true },
      { ...skill('Node', 'Full-Stack'), hidden: true },
      skill('Go', 'Back-end'),
    ])
  })

  test('la marque « clé » vient du CV maître, jamais de la version', () => {
    const master = content({ skills: [{ ...skill('Vue'), key: true }, skill('Node')] })
    const version = content({ skills: [skill('Vue'), { ...skill('Node'), key: true }] })

    const { content: merged } = resyncVersion(master, { content: version, layout: LAYOUT })

    assert.deepEqual(merged.skills, [{ ...skill('Vue'), key: true }, skill('Node')])
  })

  test('rapproche les expériences par type, entreprise et date de début, et garde leur place et leur masquage', () => {
    const master = content({
      experiences: [
        experience('Gamma', '2025-01-01'),
        experience('Alpha', '2020-01-01', { title: 'Lead', description: 'Mise à jour' }),
        experience('Beta', '2022-01-01', { kind: 'previous' }),
        experience('Delta', '2021-01-01'),
      ],
    })
    const version = content({
      experiences: [
        experience('Beta', '2022-01-01', { kind: 'previous' }),
        experience('ALPHA ', '2020-01-01', { hidden: true }),
        experience('Retirée', '2019-01-01'),
        // Same company and date but another kind: not the same experience.
        experience('Delta', '2021-01-01', { kind: 'previous' }),
      ],
    })

    const { content: merged } = resyncVersion(master, { content: version, layout: LAYOUT })

    assert.deepEqual(merged.experiences, [
      // New in the master CV, before any experience the version knows: at the top.
      experience('Gamma', '2025-01-01'),
      experience('Beta', '2022-01-01', { kind: 'previous' }),
      // Placed after Beta, the matched experience that precedes it in the master CV.
      experience('Delta', '2021-01-01'),
      experience('Alpha', '2020-01-01', {
        title: 'Lead',
        description: 'Mise à jour',
        hidden: true,
      }),
    ])
  })

  test('rapproche dans l’ordre deux expériences de même clé', () => {
    const master = content({
      experiences: [
        experience('Alpha', '2020-01-01', { title: 'Premier' }),
        experience('Alpha', '2020-01-01', { title: 'Second' }),
      ],
    })
    const version = content({
      experiences: [
        experience('Alpha', '2020-01-01', { hidden: true }),
        experience('Alpha', '2020-01-01'),
      ],
    })

    const { content: merged } = resyncVersion(master, { content: version, layout: LAYOUT })

    assert.deepEqual(
      merged.experiences.map((e) => [e.title, e.hidden === true]),
      [
        ['Premier', true],
        ['Second', false],
      ],
    )
  })

  test('garde les catégories mises en avant encore portées par une compétence affichée et nomme les autres', () => {
    const master = content({
      skills: [skill('Vue', 'Front-end'), skill('Node', 'Full-Stack'), skill('Go', 'Back-end')],
    })
    const version = content({ skills: [skill('Vue'), { ...skill('Go'), hidden: true }] })
    const layout = { ...LAYOUT, featuredCategories: ['Front-end', 'Back-end', 'Data'] }

    const result = resyncVersion(master, { content: version, layout })

    assert.deepEqual(result.layout.featuredCategories, ['Front-end'])
    assert.deepEqual(result.removedCategories, ['Back-end', 'Data'])
  })
})

describe('isOutdated', () => {
  const SNAPSHOT = new Date('2026-03-01T00:00:00Z')
  const master = (skills: CvSkill[], updatedAt = SNAPSHOT) => ({
    content: content({ skills }),
    updatedAt,
  })
  const versionWith = (skills: CvSkill[]) => ({ sourceUpdatedAt: SNAPSHOT, skills })

  test('une version prise sur le CV maître actuel n’est pas en écart, masquage et mise en avant compris', () => {
    const skills = [skill('Vue', 'Front-end'), skill('Node')]
    assert.equal(
      isOutdated(
        master(skills),
        versionWith([
          { ...skills[0]!, featured: true },
          { ...skills[1]!, hidden: true },
        ]),
      ),
      false,
    )
  })

  test('un CV maître modifié après la copie met la version en écart', () => {
    const skills = [skill('Vue', 'Front-end')]
    assert.equal(
      isOutdated(master(skills, new Date('2026-03-02T00:00:00Z')), versionWith(skills)),
      true,
    )
  })

  test('une catégorie donnée, changée ou retirée dans le référentiel met la version en écart', () => {
    for (const [now, before] of [
      ['Full-Stack', null],
      ['Back-end', 'Full-Stack'],
      [null, 'Front-end'],
    ] as const) {
      assert.equal(
        isOutdated(master([skill('Node', now)]), versionWith([skill('Node', before)])),
        true,
        `${before} → ${now}`,
      )
    }
  })

  test('une compétence renommée ou fusionnée dans le référentiel met la version en écart', () => {
    assert.equal(isOutdated(master([skill('Vue.js')]), versionWith([skill('vue.js')])), true)
    assert.equal(
      isOutdated(master([skill('React')]), versionWith([skill('React'), skill('ReactJS')])),
      true,
    )
  })
})
