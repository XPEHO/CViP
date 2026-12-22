import { describe, expect, it } from 'vitest'
import type { CvContent } from '@/api/cv/cv.api'
import {
  draftOfSkill,
  emptySkillDraft,
  hasSkill,
  levelText,
  withoutSkill,
  withSkill,
} from './skills'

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

  it('garde la marque « clé » de la compétence modifiée', () => {
    const marked = { skills: [{ name: 'Vue.js', level: 5, years: 6, key: true }] }
    const next = withSkill(marked, { name: 'Vue.js', level: 4, years: 7 }, 0)
    expect(next.skills[0]).toEqual({ name: 'Vue.js', level: 4, years: 7, key: true })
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
})
