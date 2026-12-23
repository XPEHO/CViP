import { describe, expect, it } from 'vitest'
import type { CvContent } from '@/api/cv/cv.api'
import {
  groupSkills,
  levelText,
  withMovedCategory,
  withMovedSkill,
  withoutSkill,
  withSkill,
} from './skills'

/** Skills of two categories interleaved, and one without a category. */
const categorized = (): Pick<CvContent, 'skills'> => ({
  skills: [
    { name: 'Scrum', category: 'Agilité', level: 4, years: 5 },
    { name: 'Vue.js', category: 'Front-end', level: 5, years: 6 },
    { name: 'Kanban', category: 'Agilité', level: null, years: null },
    { name: 'Excel', category: null, level: null, years: null },
  ],
})

/** Content with two skills; only the skills matter here. */
const content = (): Pick<CvContent, 'skills'> => ({
  skills: [
    { name: 'Vue.js', level: 5, years: 6 },
    { name: 'Scrum', level: null, years: null },
  ],
})

describe('skills', () => {
  it('ajoute une compétence en fin de CV, nom nettoyé, sans toucher au contenu reçu', () => {
    const before = content()
    const next = withSkill(before, { name: '  Kafka ', level: 3, years: 2 })
    expect(next.skills.map((s) => s.name)).toEqual(['Vue.js', 'Scrum', 'Kafka'])
    expect(next.skills[2]).toEqual({ name: 'Kafka', level: 3, years: 2 })
    expect(before.skills).toHaveLength(2)
  })

  it('retire une compétence', () => {
    expect(withoutSkill(content(), 0).skills.map((s) => s.name)).toEqual(['Scrum'])
  })

  it('écrit le niveau en texte : libellé du référentiel, sinon rang sur 5', () => {
    const labels = new Map([[4, 'Confirmé']])
    expect(levelText(4, labels)).toBe('Confirmé')
    expect(levelText(2, labels)).toBe('Niveau 2/5')
    expect(levelText(null, labels)).toBe('Niveau non précisé')
  })

  it('regroupe par catégorie, dans l’ordre de leur première compétence, l’ordre du CV gardé', () => {
    const groups = groupSkills(categorized().skills)
    expect(groups.map((group) => group.category)).toEqual([
      'Agilité',
      'Front-end',
      'Autres compétences',
    ])
    expect(groups[0]!.skills.map(({ skill, index }) => [skill.name, index])).toEqual([
      ['Scrum', 0],
      ['Kanban', 2],
    ])
  })

  it('déplace une compétence dans sa catégorie, les autres gardant leur place', () => {
    const before = categorized()
    const next = withMovedSkill(before, 'Agilité', 1, 0)
    expect(next.skills.map((s) => s.name)).toEqual(['Kanban', 'Vue.js', 'Scrum', 'Excel'])
    expect(before.skills[0]!.name).toBe('Scrum')
  })

  it('déplace une catégorie entière, ses compétences dans leur ordre', () => {
    const before = categorized()
    const up = withMovedCategory(before, 'Front-end', -1)
    expect(up.skills.map((s) => s.name)).toEqual(['Vue.js', 'Scrum', 'Kanban', 'Excel'])
    const down = withMovedCategory(before, 'Agilité', 1)
    expect(down.skills.map((s) => s.name)).toEqual(['Vue.js', 'Scrum', 'Kanban', 'Excel'])
    expect(before.skills[0]!.name).toBe('Scrum')
  })

  it('ne déplace pas une catégorie au-delà du bord', () => {
    const before = categorized()
    const names = ['Scrum', 'Kanban', 'Vue.js', 'Excel']
    expect(withMovedCategory(before, 'Agilité', -1).skills.map((s) => s.name)).toEqual(names)
    expect(withMovedCategory(before, 'Autres compétences', 1).skills.map((s) => s.name)).toEqual(
      names,
    )
  })
})
