import { describe, expect, it } from 'vitest'
import type { CvContent } from '@/api/cv/cv.api'
import {
  draftOfSkill,
  emptySkillDraft,
  groupSkills,
  hasSkill,
  levelText,
  skillNeighbour,
  skillOption,
  withMovedCategory,
  withoutSkill,
  withSkill,
  withSwappedSkills,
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
  it('ajoute une compétence en fin de CV, nom nettoyé', () => {
    const next = withSkill(content(), { name: '  Kafka ', level: 3, years: 2 }, null)
    expect(next.skills.map((s) => s.name)).toEqual(['Vue.js', 'Scrum', 'Kafka'])
    expect(next.skills[2]).toEqual({ name: 'Kafka', level: 3, years: 2 })
  })

  it('modifie une compétence à sa place, sans toucher au contenu reçu', () => {
    const before = content()
    const next = withSkill(before, { name: 'Vue 3', level: 4, years: 7 }, 0)
    expect(next.skills[0]).toEqual({ name: 'Vue 3', level: 4, years: 7 })
    expect(before.skills[0]!.name).toBe('Vue.js')
  })

  it('retire une compétence', () => {
    expect(withoutSkill(content(), 0).skills.map((s) => s.name)).toEqual(['Scrum'])
  })

  it('repère une compétence déjà déclarée, sans tenir compte de la casse ni des blancs', () => {
    expect(hasSkill(content(), ' vue.JS ', null)).toBe(true)
    expect(hasSkill(content(), 'Vue.js', 0)).toBe(false)
    expect(hasSkill(content(), 'Kafka', null)).toBe(false)
  })

  it('prépare le brouillon d’une compétence, ou un brouillon vide', () => {
    expect(draftOfSkill(content(), 1)).toEqual({ name: 'Scrum', level: null, years: null })
    expect(emptySkillDraft()).toEqual({ name: '', level: null, years: null })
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

  it('cherche la voisine dans la même catégorie, aucune au bord du groupe', () => {
    const { skills } = categorized()
    expect(skillNeighbour(skills, 2, -1)).toBe(0)
    expect(skillNeighbour(skills, 0, 1)).toBe(2)
    expect(skillNeighbour(skills, 0, -1)).toBeNull()
    expect(skillNeighbour(skills, 1, 1)).toBeNull()
  })

  it('échange deux compétences sans toucher aux autres ni au contenu reçu', () => {
    const before = categorized()
    const next = withSwappedSkills(before, 2, 0)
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

  it('décrit une compétence du référentiel par sa catégorie et son nombre de consultants', () => {
    expect(skillOption({ name: 'Kubernetes', category: 'Outils', consultant_count: 31 })).toEqual({
      value: 'Kubernetes',
      detail: 'Outils · 31 consultants',
    })
    expect(skillOption({ name: 'Kubeflow', category: null, consultant_count: 1 }).detail).toBe(
      'Autres compétences · 1 consultant',
    )
  })
})
