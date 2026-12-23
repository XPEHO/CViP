import { describe, expect, it } from 'vitest'
import type { CvExperience, CvSkill } from '@/api/cv/cv.api'
import {
  drawnSections,
  experienceKeys,
  experiencesOf,
  isSectionShown,
  sectionCount,
  sectionOrder,
  skillBoard,
  withExperience,
  withMovedGroup,
  withMovedExperience,
  withMovedSection,
  withMovedSkill,
  withToggledPart,
  withToggledSection,
  withToggledSkill,
  withToggledTile,
} from './version-draft'
import type { VersionDraft } from './version-draft'

/** Skill of a category, shown unless said otherwise. */
const skill = (name: string, category: string | null, hidden = false): CvSkill => ({
  name,
  category,
  level: null,
  years: null,
  hidden,
})

/** Experience of a kind at a company. */
const experience = (company: string, kind: CvExperience['kind']): CvExperience => ({
  kind,
  company,
  title: 'Dev',
  start_date: '2024-01-01',
  end_date: null,
  description: '',
  skills: [],
})

/** Draft with these skills, experiences and layout. */
const draft = (
  skills: CvSkill[] = [],
  layout: Partial<VersionDraft['layout']> = {},
  experiences: CvExperience[] = [],
): VersionDraft => ({
  content: {
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: '',
    years_of_experience: null,
    summary: '',
    ai_expertise: '',
    skills,
    languages: [],
    education: [],
    certifications: [],
    experiences,
    sectors: [],
    interests: '',
  },
  layout: { order: [], hidden: [], featured_categories: [], anonymized: false, ...layout },
  settled: [],
})

const names = (skills: CvSkill[]) => skills.map(({ name }) => name)

describe('rubriques d’une version', () => {
  it('réunit les formations et place à la fin les rubriques que l’ordre ne nomme pas', () => {
    expect(sectionOrder({ order: ['summary', 'languages', 'skills', 'education'] })).toEqual([
      'training',
      'skills',
      'aiExpertise',
      'experience',
      'sectors',
      'interests',
    ])
  })

  it('déplace une rubrique, le profil restant en tête et les formations d’un bloc', () => {
    const moved = withMovedSection(draft([], { order: ['summary', 'skills', 'experience'] }), 3, 0)
    expect(moved.layout.order).toEqual([
      'summary',
      'education',
      'certifications',
      'languages',
      'skills',
      'experience',
      'aiExpertise',
      'sectors',
      'interests',
    ])
  })

  it('masque puis réaffiche une rubrique, les formations ensemble', () => {
    const partly = draft([], { hidden: ['languages', 'sectors'] })
    expect(isSectionShown(partly.layout, 'training')).toBe(true)

    const hidden = withToggledSection(partly, 'training')
    expect(hidden.layout.hidden).toEqual(['sectors', 'education', 'certifications', 'languages'])
    expect(isSectionShown(hidden.layout, 'training')).toBe(false)
    expect(withToggledSection(hidden, 'training').layout.hidden).toEqual(['sectors'])
    expect(withToggledPart(partly, 'languages').layout.hidden).toEqual(['sectors'])
  })
})

describe('compétences d’une version', () => {
  const SKILLS = [
    skill('Scrum', 'Agilité', true),
    skill('Kafka', 'Data'),
    skill('Kanban', 'Agilité'),
    skill('Divers', null),
    skill('Spark', 'Data', true),
  ]

  it('range les catégories comme le CV, d’après la première compétence affichée', () => {
    const board = skillBoard(SKILLS)
    expect(board.map(({ category }) => category)).toEqual(['Data', 'Agilité', 'Autres compétences'])
    expect(names(board[1]!.shown)).toEqual(['Kanban'])
    expect(names(board[1]!.hidden)).toEqual(['Scrum'])
  })

  it('masque une compétence, puis la réaffiche après les autres', () => {
    const start = draft([skill('Scrum', 'Agilité'), skill('Kanban', 'Agilité')])
    const hidden = withToggledSkill(start, start.content.skills[0]!)
    expect(names(hidden.content.skills)).toEqual(['Kanban', 'Scrum'])
    expect(hidden.content.skills[1]!.hidden).toBe(true)

    const shown = withToggledSkill(hidden, hidden.content.skills[1]!)
    expect(names(skillBoard(shown.content.skills)[0]!.shown)).toEqual(['Kanban', 'Scrum'])
    expect(start.content.skills[0]!.hidden).toBe(false)
  })

  it('retire du haut du CV une catégorie dont plus rien n’est affiché', () => {
    const start = draft(SKILLS, { featured_categories: ['Data', 'Agilité'] })
    const hidden = withToggledSkill(start, SKILLS[1]!)
    expect(hidden.layout.featured_categories).toEqual(['Agilité'])
  })

  it('déplace une compétence dans sa catégorie, et une catégorie avec ses tuiles', () => {
    const start = draft([skill('Vue', 'Web'), skill('React', 'Web'), skill('Kafka', 'Data')], {
      featured_categories: ['Web', 'Data'],
    })
    expect(names(withMovedSkill(start, 'Web', 1, 0).content.skills)).toEqual([
      'React',
      'Vue',
      'Kafka',
    ])
    const moved = withMovedGroup(start, 1, 0)
    expect(names(moved.content.skills)).toEqual(['Kafka', 'Vue', 'React'])
    expect(moved.layout.featured_categories).toEqual(['Data', 'Web'])
  })

  it('met trois catégories au plus en haut du CV, jamais les compétences sans catégorie', () => {
    const start = draft(
      ['A', 'B', 'C', 'D', null].map((category, i) => skill(`s${i}`, category)),
      { featured_categories: ['A', 'B'] },
    )
    const full = withToggledTile(start, 'D')
    expect(full.layout.featured_categories).toEqual(['A', 'B', 'D'])
    expect(withToggledTile(full, 'C')).toBe(full)
    expect(withToggledTile(full, 'A').layout.featured_categories).toEqual(['B', 'D'])
    expect(withToggledTile(start, 'Autres compétences').layout.featured_categories).toEqual([
      'A',
      'B',
    ])
  })
})

describe('expériences d’une version', () => {
  const EXPERIENCES = [
    experience('Alpha', 'mission'),
    experience('Ancien', 'previous'),
    experience('Beta', 'mission'),
  ]
  const start = draft([], {}, EXPERIENCES)

  it('déplace une expérience parmi celles de son bloc, sans toucher aux autres', () => {
    const moved = withMovedExperience(start, 'mission', 1, 0)
    expect(moved.content.experiences.map(({ company }) => company)).toEqual([
      'Beta',
      'Ancien',
      'Alpha',
    ])
    expect(experiencesOf(moved.content.experiences, 'previous')[0]!.index).toBe(1)
  })

  it('réécrit une expérience sans changer l’original', () => {
    const changed = withExperience(start, 1, { description: 'Texte adapté' })
    expect(changed.content.experiences[1]!.description).toBe('Texte adapté')
    expect(start.content.experiences[1]!.description).toBe('')
    expect(withExperience(start, 9, { hidden: true })).toBe(start)
  })

  it('dit ce que contient chaque rubrique', () => {
    const { content } = draft([skill('Vue', 'Web'), skill('Node', 'Web', true)], {}, [
      experience('Client A', 'mission'),
    ])
    const filled = {
      ...content,
      sectors: ['Banque', 'Santé'],
      interests: 'Trail',
      languages: [{ code: 'en', level: 'B2' }],
    } as VersionDraft['content']

    expect(sectionCount(filled, 'skills')).toBe('1 sur 2')
    expect(sectionCount(filled, 'experience')).toBe('1 sur 1')
    expect(sectionCount(filled, 'training')).toBe('1 élément')
    expect(sectionCount(filled, 'sectors')).toBe('')
    expect(sectionCount(filled, 'aiExpertise')).toBe('Vide')
    expect(sectionCount(filled, 'interests')).toBe('')
  })

  it('ne compte sur le CV que les rubriques affichées qui ont quelque chose à montrer', () => {
    const shown = draft([skill('Vue', 'Web')], { order: ['experience', 'skills'] }, [
      { ...experience('Client A', 'mission'), hidden: true },
    ])
    expect(drawnSections(shown)).toEqual(['skills'])
    expect(drawnSections(withToggledSection(shown, 'skills'))).toEqual([])
  })

  it('reconnaît une expérience après un déplacement, même à côté d’une autre pareille', () => {
    const a = experience('Client A', 'mission')
    const b = experience('Client B', 'mission')
    const [first, second, third] = experienceKeys([a, b, a])
    expect(new Set([first, second, third]).size).toBe(3)
    expect(experienceKeys([b, { ...a, description: 'réécrite' }])).toEqual([second, first])
  })
})
