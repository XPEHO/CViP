import { describe, expect, it } from 'vitest'
import type { CvContent, CvExperience, CvMission } from '@/api/cv/cv.api'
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

/** Running mission of a fictitious client. */
const experience = (
  mission: Partial<CvMission>,
  values: Partial<CvExperience> = {},
): CvExperience => ({
  kind: 'mission',
  company: 'Banque Ouest',
  title: 'Développeuse',
  start_date: '2026-01-05',
  end_date: null,
  description: 'Texte enregistré.',
  skills: [],
  ...values,
  mission: {
    id: 'e1',
    linked: false,
    client_id: null,
    client_name: 'Banque Ouest',
    project_name: null,
    team_context: null,
    owner_name: null,
    kept_apart_from: [],
    twin_id: null,
    ...mission,
  },
})

describe('mergeCv', () => {
  it('reporte la saisie sur la mission que le commercial a créée entre-temps, sans doublon', () => {
    const base = { ...BASE, experiences: [experience({})] }
    const mine = {
      ...BASE,
      experiences: [
        experience(
          { team_context: 'Trois équipes' },
          { description: 'Réécrit.', skills: ['Vue.js'] },
        ),
      ],
    }
    const created = experience({ id: 'm1', linked: true }, { title: 'Tech lead' })
    const other = experience({ id: 'm2', linked: true }, { start_date: '2025-01-01' })

    const { content } = mergeCv(base, mine, { ...BASE, experiences: [other, created] })

    expect(content.experiences).toEqual([
      experience(
        { id: 'm1', linked: true, team_context: 'Trois équipes' },
        { title: 'Tech lead', description: 'Réécrit.', skills: ['Vue.js'] },
      ),
    ])
  })

  it('garde la mission saisie quand aucune mission créée ne la remplace', () => {
    const base = { ...BASE, experiences: [experience({})] }
    const mine = { ...BASE, experiences: [experience({}, { description: 'Réécrit.' })] }

    expect(mergeCv(base, mine, BASE).content.experiences).toEqual(mine.experiences)
  })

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
