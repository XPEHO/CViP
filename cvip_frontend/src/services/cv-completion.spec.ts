import { describe, expect, it } from 'vitest'
import type { CvContent } from '@/api/cv/cv.api'
import { completionOf } from './cv-completion'

const EMPTY: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: '',
  years_of_experience: null,
  summary: '',
  ai_expertise: '',
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: [],
  interests: '',
}

const mission = (description: string) => ({
  kind: 'mission' as const,
  company: 'Client fictif',
  title: 'Développeuse',
  start_date: '2023-01-01',
  end_date: null,
  description,
  skills: ['Kafka'],
})

/** What is missing from each part of this CV, `null` when nothing is. */
const todo = (values: Partial<CvContent>) =>
  completionOf({ ...EMPTY, ...values }, '2026-12-23').map((part) => part.todo)

describe('completionOf', () => {
  it('dit ce qui est vide', () => {
    expect(todo({})).toEqual(['Synthèse vide', 'Vide', 'Vide', 'Vide', 'Vide'])
  })

  it('compte les expériences à compléter et les compétences sans niveau', () => {
    const values: Partial<CvContent> = {
      summary: 'Une synthèse.',
      experiences: [mission(''), mission('Fait.')],
      skills: [{ name: 'Vue.js', level: null, years: null }],
      languages: [{ code: 'en', level: 'C1' }],
    }

    expect(todo(values)).toEqual([null, '1 à compléter', '1 sans niveau', null, 'Vide'])
  })

  it('propose d’ajouter les compétences citées une fois les niveaux remplis', () => {
    const values: Partial<CvContent> = {
      experiences: [mission('Fait.')],
      skills: [{ name: 'Vue.js', level: 4, years: 3 }],
    }

    expect(todo(values)[2]).toBe('1 à ajouter')
  })

  it('nomme chaque partie', () => {
    expect(completionOf(EMPTY, '2026-12-23').map((part) => part.label)).toEqual([
      'Profil',
      'Parcours',
      'Compétences',
      'Formations et langues',
      'Expertise IA',
    ])
  })

  it('mène « Expertise IA » à son champ du Profil, et dit s’il est vide', () => {
    const last = (ai_expertise: string) =>
      completionOf({ ...EMPTY, ai_expertise }, '2026-12-23').at(-1)

    expect(last('  ')).toMatchObject({ hash: '#ai-expertise', todo: 'Vide' })
    expect(last('Revue assistée.')?.todo).toBeNull()
  })
})
