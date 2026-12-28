import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { CvContent, CvExperience, CvLayout, CvSkill } from 'cvip_cv_render/document'
import { VersionGapChangedError } from './cv.errors.ts'
import { diffVersion } from './version-diff.ts'
import { isOutdated, settleGaps, takeGaps } from './version-resync.ts'

/** Skill without version flags. */
const skill = (name: string, values: Partial<CvSkill> = {}): CvSkill => ({
  name,
  category: null,
  level: 3,
  years: 2,
  ...values,
})

/** Skill in a category of the referential, known by its identifier and its current name. */
const inCategory = (name: string, categoryId: string, category: string): CvSkill =>
  skill(name, { categoryId, category })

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

const LAYOUT: CvLayout = {
  order: ['experience', 'summary'],
  hidden: ['interests'],
  featuredCategories: [],
  anonymized: true,
}

/** Identifiers of the differences, all of them or those of one section. */
const idsOf = (
  master: CvContent,
  sourceContent: CvContent,
  version: CvContent,
  section?: string,
): string[] =>
  diffVersion(master, { content: version, sourceContent })
    .filter((s) => !section || s.section === section)
    .flatMap((s) => s.entries.map((entry) => entry.id))

/** Version once every difference is taken. */
const takeAll = (
  master: CvContent,
  source: CvContent,
  version: CvContent = source,
  layout: CvLayout = LAYOUT,
) => takeGaps(master, source, { content: version, layout }, idsOf(master, source, version))

describe('takeGaps', () => {
  test('ne reprend que les écarts choisis et garde la mise en page', () => {
    const source = content({ sectors: ['Banque'] })
    const master = content({ summary: 'Maître', jobTitle: 'Architecte', sectors: ['Assurance'] })
    const version = content({ summary: 'Réécrite', jobTitle: 'Lead', sectors: ['Banque'] })
    const taken = takeGaps(
      master,
      source,
      { content: version, layout: LAYOUT },
      idsOf(master, source, version, 'summary'),
    )
    assert.deepEqual(taken.content, { ...version, summary: 'Maître' })
    assert.deepEqual(taken.layout, LAYOUT)
  })

  test('reprendre une expérience modifiée garde le texte réécrit si le maître ne l’a pas changé', () => {
    const source = content({
      experiences: [experience('Alpha', '2020-01-01', { description: 'Maître' })],
    })
    const master = content({
      experiences: [
        experience('Alpha', '2020-01-01', { description: 'Maître', endDate: '2024-12-31' }),
      ],
    })
    const version = content({
      experiences: [experience('Alpha', '2020-01-01', { description: 'Réécrit', hidden: true })],
    })
    assert.deepEqual(takeAll(master, source, version).content.experiences, [
      experience('Alpha', '2020-01-01', {
        description: 'Réécrit',
        endDate: '2024-12-31',
        hidden: true,
      }),
    ])
  })

  test('garde l’ordre et le masquage des compétences ; une nouvelle rejoint sa catégorie', () => {
    const source = content({
      skills: [skill('vue', { category: 'Web' }), skill('Go', { category: 'Back' }), skill('PHP')],
    })
    const master = content({
      skills: [
        skill('Nuxt', { category: 'Web' }),
        skill('Vue', { category: 'Web', level: 5 }),
        skill('Go', { category: 'Back' }),
        skill('Data', { category: 'Data' }),
      ],
    })
    const version = content({
      skills: [
        skill('Go', { category: 'Back' }),
        skill('vue', { category: 'Web', hidden: true }),
        skill('PHP'),
      ],
    })
    assert.deepEqual(takeAll(master, source, version).content.skills, [
      skill('Go', { category: 'Back' }),
      skill('Vue', { category: 'Web', level: 5, hidden: true }),
      skill('Nuxt', { category: 'Web' }),
      skill('Data', { category: 'Data' }),
    ])
  })

  test('garde l’ordre des expériences ; une nouvelle suit celle qui la précède dans le CV maître', () => {
    const beta = experience('Beta', '2022-01-01', { kind: 'previous' })
    const source = content({
      experiences: [
        experience('Alpha', '2020-01-01'),
        beta,
        experience('Retirée', '2019-01-01'),
        // Same company and date but another kind: not the same experience.
        experience('Delta', '2021-01-01', { kind: 'previous' }),
      ],
    })
    const master = content({
      experiences: [
        experience('Gamma', '2025-01-01'),
        experience('Alpha', '2020-01-01', { title: 'Lead' }),
        beta,
        experience('Delta', '2021-01-01'),
      ],
    })
    const [alpha, , removed, delta] = source.experiences
    const version = content({ experiences: [beta, { ...alpha!, hidden: true }, removed!, delta!] })
    assert.deepEqual(takeAll(master, source, version).content.experiences, [
      experience('Gamma', '2025-01-01'),
      beta,
      experience('Delta', '2021-01-01'),
      experience('Alpha', '2020-01-01', { title: 'Lead', hidden: true }),
    ])
  })

  test('rapproche dans l’ordre deux expériences de même clé', () => {
    const source = content({
      experiences: [experience('Alpha', '2020-01-01'), experience('Alpha', '2020-01-01')],
    })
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
    assert.deepEqual(
      takeAll(master, source, version).content.experiences.map((e) => [e.title, e.hidden === true]),
      [
        ['Premier', true],
        ['Second', false],
      ],
    )
  })

  test('reprend les secteurs sans toucher à ceux saisis dans la version', () => {
    const source = content({ sectors: ['Banque', 'Énergie'] })
    const master = content({ sectors: ['Banque', 'Assurance'] })
    const version = content({ sectors: ['Finance durable', 'Banque', 'Énergie'] })
    assert.deepEqual(takeAll(master, source, version).content.sectors, [
      'Finance durable',
      'Banque',
      'Assurance',
    ])
  })

  test('retire des tuiles les catégories qu’aucune compétence affichée ne porte plus, et les nomme', () => {
    const source = content({ skills: [skill('Vue'), skill('Go')] })
    const master = content({
      skills: [skill('Vue', { category: 'Front-end' }), skill('Go', { category: 'Back-end' })],
    })
    const version = content({ skills: [skill('Vue'), skill('Go', { hidden: true })] })
    const layout = { ...LAYOUT, featuredCategories: ['Front-end', 'Back-end', 'Data'] }
    const taken = takeAll(master, source, version, layout)
    assert.deepEqual(taken.layout.featuredCategories, ['Front-end'])
    assert.deepEqual(taken.removedCategories, ['Back-end', 'Data'])
  })

  test('une catégorie renommée garde sa tuile sous son nouveau nom', () => {
    const source = content({
      skills: [inCategory('Vue', 'c1', 'Front'), inCategory('React', 'c1', 'Front')],
    })
    const master = content({
      skills: [inCategory('Vue', 'c1', 'Web'), inCategory('React', 'c1', 'Web')],
    })
    const layout = { ...LAYOUT, featuredCategories: ['Front'] }
    const taken = takeAll(master, source, source, layout)
    assert.deepEqual(taken.layout.featuredCategories, ['Web'])
    assert.deepEqual(taken.removedCategories, [])
  })

  test('une catégorie fusionnée dans une autre quitte les tuiles', () => {
    const source = content({
      skills: [inCategory('Vue', 'c1', 'Front'), inCategory('Go', 'c2', 'Back')],
    })
    const master = content({
      skills: [inCategory('Vue', 'c2', 'Back'), inCategory('Go', 'c2', 'Back')],
    })
    const layout = { ...LAYOUT, featuredCategories: ['Front', 'Back'] }
    const taken = takeAll(master, source, source, layout)
    assert.deepEqual(taken.layout.featuredCategories, ['Back'])
    assert.deepEqual(taken.removedCategories, ['Front'])
  })

  /**
   * Takes the differences one at a time, as the button of each gap does; `saved` saves between two, which puts the
   * gap taken into the source.
   */
  const takeOneByOne = (master: CvContent, source: CvContent, layout: CvLayout, saved: boolean) => {
    let held = source
    let version = { content: source, layout }
    let removed: string[] = []
    for (let id: string | undefined = idsOf(master, held, version.content)[0]; id;) {
      const taken = takeGaps(master, held, version, [id])
      removed = [...removed, ...taken.removedCategories]
      version = { content: taken.content, layout: taken.layout }
      if (saved) held = JSON.parse(JSON.stringify(settleGaps(master, held, [id]))) as CvContent
      id = idsOf(master, held, version.content).find((next) => next !== id)
    }
    return { ...version, removed }
  }

  for (const saved of [false, true]) {
    const when = saved ? 'avec' : 'sans'

    test(`une catégorie renommée reprise écart par écart, ${when} enregistrement, garde sa tuile à sa place`, () => {
      const source = content({
        skills: [
          inCategory('Vue', 'c1', 'Front'),
          inCategory('Java', 'c2', 'Back'),
          inCategory('Kotlin', 'c2', 'Back'),
          inCategory('Jira', 'c3', 'Outils'),
        ],
      })
      const master = content({
        skills: source.skills.map((s) =>
          s.categoryId === 'c2' ? { ...s, category: 'Backend' } : s,
        ),
      })
      const layout = { ...LAYOUT, featuredCategories: ['Front', 'Back', 'Outils'] }
      const taken = takeOneByOne(master, source, layout, saved)
      assert.deepEqual(taken.layout.featuredCategories, ['Front', 'Backend', 'Outils'])
      assert.deepEqual(taken.removed, [])
    })

    test(`une catégorie fusionnée reprise écart par écart, ${when} enregistrement, quitte les tuiles`, () => {
      const source = content({
        skills: [
          inCategory('Vue', 'c1', 'Front'),
          inCategory('Nuxt', 'c1', 'Front'),
          inCategory('Go', 'c2', 'Back'),
        ],
      })
      const master = content({
        skills: source.skills.map((s) => ({ ...s, categoryId: 'c2', category: 'Back' })),
      })
      const layout = { ...LAYOUT, featuredCategories: ['Front'] }
      const taken = takeOneByOne(master, source, layout, saved)
      assert.deepEqual(taken.layout.featuredCategories, [])
      assert.deepEqual(taken.removed, ['Front'])
    })
  }

  test('refuse un écart qui n’existe pas ou plus', () => {
    const source = content()
    assert.throws(
      () => takeGaps(content(), source, { content: source, layout: LAYOUT }, ['0123456789abcdef']),
      VersionGapChangedError,
    )
  })
})

describe('settleGaps', () => {
  const source = content({
    summary: 'Avant',
    skills: [skill('Vue'), skill('PHP')],
    sectors: ['Banque'],
  })
  const master = content({
    summary: 'Après',
    skills: [skill('Vue', { level: 5 }), skill('Go')],
    sectors: ['Banque'],
  })

  test('un écart gardé ne revient pas, les autres restent', () => {
    const kept = settleGaps(master, source, idsOf(master, source, source, 'skills'))
    const left = diffVersion(master, { content: source, sourceContent: kept })
    assert.deepEqual(
      left.map((section) => section.section),
      ['summary'],
    )
  })

  test('un écart gardé revient si le CV maître change encore sur ce point', () => {
    const kept = settleGaps(master, source, idsOf(master, source, source))
    assert.equal(isOutdated(master, { content: source, sourceContent: kept }), false)
    const later = { ...master, summary: 'Encore après' }
    assert.deepEqual(diffVersion(later, { content: source, sourceContent: kept }), [
      {
        section: 'summary',
        entries: [
          {
            id: idsOf(later, kept, source)[0],
            kind: 'modified',
            changes: [{ field: 'summary', before: 'Avant', after: 'Encore après' }],
          },
        ],
      },
    ])
  })

  test('un écart qui n’existe plus est ignoré, et la source reçue n’est pas modifiée', () => {
    const before = structuredClone(source)
    assert.deepEqual(settleGaps(master, source, ['0123456789abcdef']), source)
    settleGaps(master, source, idsOf(master, source, source))
    assert.deepEqual(source, before)
  })
})

describe('ajout refusé', () => {
  const source = content({ skills: [skill('Vue')] })
  const master = content({ skills: [skill('Vue'), skill('Go')] })
  const settled = settleGaps(master, source, idsOf(master, source, source))

  test('ne revient pas tant que le CV maître ne le change plus', () => {
    assert.deepEqual(idsOf(master, settled, source), [])
    const other = content({ skills: [skill('Vue', { level: 5 }), skill('Go')] })
    assert.deepEqual(
      diffVersion(other, { content: source, sourceContent: settled })[0]?.entries.map(
        ({ kind, name }) => [kind, name],
      ),
      [['modified', 'Vue']],
    )
  })

  test('est reproposé en entier quand le CV maître le modifie, et se refuse à nouveau', () => {
    const changed = content({ skills: [skill('Vue'), skill('Go', { level: 5 })] })
    const [section] = diffVersion(changed, { content: source, sourceContent: settled })
    assert.deepEqual(
      section?.entries.map(({ kind, name, details }) => [kind, name, details]),
      [
        [
          'added',
          'Go',
          [
            { field: 'level', value: '5' },
            { field: 'years', value: '2' },
          ],
        ],
      ],
    )
    assert.deepEqual(
      takeAll(changed, settled, source).content.skills.map(({ name, level }) => [name, level]),
      [
        ['Vue', 3],
        ['Go', 5],
      ],
    )
    const again = settleGaps(changed, settled, idsOf(changed, settled, source))
    assert.deepEqual(idsOf(changed, again, source), [])
  })

  test('refusé dans une version, reste proposé dans les autres', () => {
    assert.deepEqual(idsOf(master, settled, source), [])
    assert.equal(idsOf(master, source, source).length, 1)
  })
})

describe('isOutdated', () => {
  test('une version prise sur le CV maître actuel n’est pas en écart, masquage et réécriture compris', () => {
    const master = content({ skills: [skill('Vue')] })
    const version = content({ summary: 'Réécrite', skills: [skill('Vue', { hidden: true })] })
    assert.equal(isOutdated(master, { content: version, sourceContent: master }), false)
  })

  test('un CV maître changé, ou une compétence renommée, recatégorisée ou fusionnée, met la version en écart', () => {
    const source = content({ skills: [skill('Node'), skill('ReactJS')] })
    for (const changes of [
      { summary: 'Autre' },
      { skills: [skill('NODE'), skill('ReactJS')] },
      { skills: [skill('Node', { category: 'Full-Stack' }), skill('ReactJS')] },
      { skills: [skill('Node')] },
    ]) {
      assert.equal(
        isOutdated({ ...source, ...changes }, { content: source, sourceContent: source }),
        true,
        JSON.stringify(changes),
      )
    }
  })
})

describe('choix du commercial gardés quand le CV maître corrige un élément', () => {
  /** Whether each experience of a content is masked, by company and start date. */
  const masks = (cv: CvContent) =>
    cv.experiences.map((e) => [e.company, e.startDate, e.hidden ?? false])

  test('une expérience masquée le reste quand sa date de début ou sa société est corrigée', () => {
    const source = content({
      experiences: [experience('Alpha', '2024-01-01'), experience('Beta', '2022-01-01')],
    })
    const version = content({
      experiences: source.experiences.map((e) => ({ ...e, hidden: true })),
    })
    const master = content({
      experiences: [experience('Alpha', '2024-02-01'), experience('Beta Groupe', '2022-01-01')],
    })
    assert.deepEqual(masks(takeAll(master, source, version).content), [
      ['Alpha', '2024-02-01', true],
      ['Beta Groupe', '2022-01-01', true],
    ])
  })

  test('une expérience corrigée garde son texte réécrit et sa place, en un seul écart', () => {
    const source = content({
      experiences: [
        experience('Alpha', '2024-01-01', { description: 'Maître' }),
        experience('Beta', '2020-01-01', { endDate: '2021-12-31' }),
      ],
    })
    const [alpha, beta] = source.experiences as [CvExperience, CvExperience]
    const version = content({ experiences: [beta, { ...alpha, description: 'Réécrit' }] })
    const master = content({
      experiences: [
        { ...alpha, company: 'Alpha Groupe' },
        { ...beta, startDate: '2020-03-01' },
      ],
    })
    const entries = diffVersion(master, { content: version, sourceContent: source })[0]?.entries
    assert.deepEqual(
      entries?.map(({ kind, name, changes }) => [kind, name, changes]),
      [
        [
          'modified',
          'Alpha Groupe',
          [{ field: 'company', before: 'Alpha', after: 'Alpha Groupe' }],
        ],
        ['modified', 'Beta', [{ field: 'startDate', before: '2020-01-01', after: '2020-03-01' }]],
      ],
    )
    const taken = takeAll(master, source, version).content
    assert.deepEqual(
      taken.experiences.map((e) => [e.company, e.startDate, e.description]),
      [
        ['Beta', '2020-03-01', ''],
        ['Alpha Groupe', '2024-01-01', 'Réécrit'],
      ],
    )
    assert.equal(isOutdated(master, { content: taken, sourceContent: master }), false)
  })

  test('une expérience corrigée puis gardée telle quelle reste rapprochée du CV maître', () => {
    const held = experience('Alpha', '2024-01-01')
    const source = content({ experiences: [held] })
    const corrected = content({ experiences: [{ ...held, startDate: '2024-02-01' }] })
    const settled = settleGaps(corrected, source, idsOf(corrected, source, source))
    assert.deepEqual(idsOf(corrected, settled, source), [])
    // Later, the master CV ends it: the same experience, not one more.
    const ended = content({
      experiences: [{ ...held, startDate: '2024-02-01', endDate: '2025-01-31' }],
    })
    assert.deepEqual(
      takeAll(ended, settled, source).content.experiences.map((e) => [e.startDate, e.endDate]),
      [['2024-01-01', '2025-01-31']],
    )
  })

  test('une autre mission chez le même client, à une autre période, n’est pas une correction', () => {
    const former = experience('Alpha', '2020-01-01', { endDate: '2021-12-31' })
    const source = content({ experiences: [former] })
    const version = content({ experiences: [{ ...former, description: 'Réécrit' }] })
    const master = content({ experiences: [experience('Alpha', '2025-01-01')] })
    assert.deepEqual(
      diffVersion(master, { content: version, sourceContent: source })[0]?.entries.map(
        ({ kind }) => kind,
      ),
      ['added', 'removed'],
    )
  })

  test('une compétence renommée ou fusionnée est un seul écart, et reste masquée à sa place', () => {
    const source = content({
      skills: [skill('Vue', { referentialIds: ['v'] }), skill('Outil', { referentialIds: ['o'] })],
    })
    const version = content({
      skills: [{ ...source.skills[1]!, hidden: true }, source.skills[0]!],
    })
    for (const referentialIds of [['o'], ['autre', 'o']]) {
      const master = content({
        skills: [source.skills[0]!, skill('Logiciel', { referentialIds })],
      })
      const [section] = diffVersion(master, { content: version, sourceContent: source })
      assert.deepEqual(
        section?.entries.map(({ kind, name, changes }) => [kind, name, changes]),
        [['modified', 'Logiciel', [{ field: 'name', before: 'Outil', after: 'Logiciel' }]]],
      )
      assert.deepEqual(
        takeAll(master, source, version).content.skills.map((s) => [s.name, s.hidden ?? false]),
        [
          ['Logiciel', true],
          ['Vue', false],
        ],
      )
    }
  })

  test('une compétence au nom gardé reste rapprochée du CV maître', () => {
    const source = content({ skills: [skill('Outil', { referentialIds: ['o'] })] })
    const renamed = content({ skills: [skill('Logiciel', { referentialIds: ['o'] })] })
    const settled = settleGaps(renamed, source, idsOf(renamed, source, source))
    assert.deepEqual(idsOf(renamed, settled, source), [])
    const raised = content({ skills: [skill('Logiciel', { referentialIds: ['o'], level: 5 })] })
    assert.deepEqual(
      takeAll(raised, settled, source).content.skills.map((s) => [s.name, s.level]),
      [['Outil', 5]],
    )
  })

  test('une compétence remplacée par une autre reste un ajout et un retrait', () => {
    const source = content({ skills: [skill('Vue', { referentialIds: ['v'] })] })
    const master = content({ skills: [skill('Go', { referentialIds: ['g'] })] })
    assert.deepEqual(
      diffVersion(master, { content: source, sourceContent: source })[0]?.entries.map(
        ({ kind }) => kind,
      ),
      ['added', 'removed'],
    )
  })

  test('une nouvelle expérience s’affiche, même à côté d’une expérience masquée', () => {
    const held = experience('Alpha', '2024-01-01')
    const source = content({ experiences: [held] })
    const version = content({ experiences: [{ ...held, hidden: true }] })
    const master = content({ experiences: [experience('Alpha', '2025-01-01'), held] })
    assert.deepEqual(masks(takeAll(master, source, version).content), [
      ['Alpha', '2025-01-01', false],
      ['Alpha', '2024-01-01', true],
    ])
  })

  test('une compétence qui change de catégorie rejoint la sienne sans déplacer les autres', () => {
    const [java, spring, jira] = [
      skill('Java', { category: 'Back' }),
      skill('Spring', { category: 'Back' }),
      skill('Jira', { category: 'Outils' }),
    ]
    const source = content({ skills: [java, spring, jira] })
    const master = content({ skills: [{ ...java, category: 'Outils' }, spring, jira] })
    assert.deepEqual(
      takeAll(master, source).content.skills.map((s) => [s.name, s.category]),
      [
        ['Spring', 'Back'],
        ['Jira', 'Outils'],
        ['Java', 'Outils'],
      ],
    )
  })

  test('une compétence dont la nouvelle catégorie est absente de la version garde sa place', () => {
    const [java, spring] = [
      skill('Java', { category: 'Back' }),
      skill('Spring', { category: 'Back' }),
    ]
    const source = content({ skills: [java, spring] })
    const master = content({ skills: [{ ...java, category: 'Langages' }, spring] })
    assert.deepEqual(
      takeAll(master, source).content.skills.map((s) => s.name),
      ['Java', 'Spring'],
    )
  })
})
