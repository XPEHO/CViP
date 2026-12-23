import { describe, expect, it } from 'vitest'
import type { CvContent } from '@/api/cv/cv.api'
import { draftOf, emptyDraft, trainingRows, withDraft, withoutEntry } from './training'

/** Fictitious CV with one degree and two certifications. */
function cv(): CvContent {
  return {
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: '',
    years_of_experience: null,
    summary: '',
    ai_expertise: '',
    skills: [],
    languages: [],
    education: [{ degree: 'Master fictif', school: 'Université fictive', year: 2014 }],
    certifications: [
      {
        title: 'Certification ancienne',
        organization: 'Organisme A',
        obtained_on: '2019-05-01',
        expires_on: '2022-05-01',
      },
      {
        title: 'Certification récente',
        organization: null,
        obtained_on: '2026-01-15',
        expires_on: '2027-01-15',
      },
    ],
    experiences: [],
    sectors: [],
    interests: '',
  }
}

describe('training', () => {
  it('liste diplômes et certifications, les plus récents d’abord', () => {
    expect(trainingRows(cv()).map((row) => row.ref)).toEqual([
      { kind: 'certification', index: 1 },
      { kind: 'certification', index: 0 },
      { kind: 'degree', index: 0 },
    ])
  })

  it('ajoute une entrée selon son type, en ne gardant que les champs de ce type', () => {
    const degree = withDraft(
      cv(),
      {
        ...emptyDraft('degree'),
        title: ' Licence ',
        organization: 'IUT',
        year: 2010,
        obtained_on: '2010-06-01',
      },
      null,
    )
    expect(degree.education[1]).toEqual({ degree: 'Licence', school: 'IUT', year: 2010 })

    const certification = withDraft(
      cv(),
      {
        ...emptyDraft(),
        title: 'Nouvelle',
        year: 2020,
        obtained_on: '2025-01-01',
        expires_on: null,
      },
      null,
    )
    expect(certification.certifications[2]).toEqual({
      title: 'Nouvelle',
      organization: null,
      obtained_on: '2025-01-01',
      expires_on: null,
    })
  })

  it('modifie une entrée en place et laisse le CV d’origine intact', () => {
    const original = cv()
    const ref = { kind: 'certification', index: 0 } as const
    const draft = draftOf(original, ref)
    expect(draft).toEqual({
      kind: 'certification',
      title: 'Certification ancienne',
      organization: 'Organisme A',
      year: null,
      obtained_on: '2019-05-01',
      expires_on: '2022-05-01',
    })

    const next = withDraft(original, { ...draft, expires_on: '2025-05-01' }, ref)

    expect(next.certifications[0]!.expires_on).toBe('2025-05-01')
    expect(next.certifications).toHaveLength(2)
    expect(original.certifications[0]!.expires_on).toBe('2022-05-01')
    expect(draftOf(original, { kind: 'degree', index: 0 })).toMatchObject({
      kind: 'degree',
      title: 'Master fictif',
      organization: 'Université fictive',
      year: 2014,
    })
  })

  it('retire une entrée sans toucher à l’autre section', () => {
    const next = withoutEntry(cv(), { kind: 'degree', index: 0 })
    expect(next.education).toEqual([])
    expect(next.certifications).toHaveLength(2)
  })
})
