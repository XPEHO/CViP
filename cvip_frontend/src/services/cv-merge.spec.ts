import { describe, expect, it } from 'vitest'
import type { CvContent } from '@/api/cv/cv.api'
import { mergeCv, RUBRIC_LABELS } from './cv-merge'

const BASE: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: 'Synthèse de départ.',
  ai_expertise: '',
  skills: [{ name: 'Vue.js', level: 3, years: 2 }],
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: ['Banque'],
  interests: '',
}

describe('mergeCv', () => {
  it('pose ce qui a été saisi sur la version lue ensuite', () => {
    const mine = { ...BASE, summary: 'Ma synthèse.' }
    const theirs = { ...BASE, job_title: 'Architecte' }

    expect(mergeCv(BASE, mine, theirs)).toEqual({
      content: { ...theirs, summary: 'Ma synthèse.' },
      clashes: [],
    })
  })

  it('garde la saisie quand la même rubrique a changé des deux côtés, et la signale', () => {
    const mine = { ...BASE, summary: 'Ma synthèse.', sectors: ['Banque', 'Santé'] }
    const theirs = { ...BASE, summary: 'La leur.', interests: 'Voile' }

    const merged = mergeCv(BASE, mine, theirs)

    expect(merged.content).toEqual({ ...mine, interests: 'Voile' })
    expect(merged.clashes).toEqual(['summary'])
    expect(RUBRIC_LABELS.summary).toBe('Synthèse')
  })

  it('ne signale pas la même valeur saisie des deux côtés', () => {
    const same = { ...BASE, years_of_experience: 6 }

    expect(mergeCv(BASE, same, structuredClone(same)).clashes).toEqual([])
  })
})
