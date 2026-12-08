import { describe, expect, it } from 'vitest'
import type { CvExperience } from '@/api/cv/cv.api'
import { skillUsage, suggestedSkills, usageText } from './skill-usage'

/** Experience with only what the calculation reads. */
const experience = (start: string, end: string | null, skills: string[]): CvExperience => ({
  kind: 'mission',
  company: 'Client fictif',
  title: 'Développeur',
  start_date: start,
  end_date: end,
  description: '',
  skills,
})

const TODAY = '2026-12-03'
const experiences = [
  experience('2020-01-01', '2021-12-31', ['Java', 'Kafka']),
  experience('2021-01-01', '2022-03-31', ['kafka ']),
  experience('2024-03-01', null, ['Jira']),
]

describe('skill-usage', () => {
  it('compte les expériences qui citent une compétence, sans tenir compte de la casse', () => {
    const usage = skillUsage({ experiences }, TODAY)
    expect(usage.get('kafka')?.experiences).toBe(2)
    expect(usage.get('java')?.experiences).toBe(1)
    expect(usage.get('scrum')).toBeUndefined()
  })

  it('compte une seule fois les mois où deux expériences se chevauchent', () => {
    const usage = skillUsage({ experiences }, TODAY)
    // January 2020 to March 2022, the overlap of 2021 counted once.
    expect(usage.get('kafka')?.months).toBe(27)
    expect(usage.get('java')?.months).toBe(24)
  })

  it('compte une expérience en cours jusqu’au mois courant', () => {
    expect(skillUsage({ experiences }, TODAY).get('jira')?.months).toBe(34)
  })

  it('compte une expérience aux dates incohérentes, sans durée', () => {
    const usage = skillUsage(
      { experiences: [experience('2024-05-01', '2023-01-31', ['Go'])] },
      TODAY,
    )
    expect(usage.get('go')).toEqual({ experiences: 1, months: 0 })
  })

  it('écrit le nombre d’expériences et la durée arrondie à l’année', () => {
    expect(usageText({ experiences: 2, months: 27 })).toBe('Dans 2 expériences, 2 ans')
    expect(usageText({ experiences: 1, months: 34 })).toBe('Dans 1 expérience, 3 ans')
    expect(usageText({ experiences: 1, months: 12 })).toBe('Dans 1 expérience, 1 an')
    expect(usageText({ experiences: 1, months: 5 })).toBe('Dans 1 expérience, moins d’un an')
    expect(usageText({ experiences: 1, months: 0 })).toBe('Dans 1 expérience')
  })

  it('suggère les compétences des expériences non déclarées, les plus citées d’abord', () => {
    const suggestions = suggestedSkills(
      { experiences, skills: [{ name: 'JAVA', level: 4, years: 2 }] },
      skillUsage({ experiences }, TODAY),
    )
    expect(suggestions).toEqual([
      { name: 'Kafka', experiences: 2, years: 2 },
      { name: 'Jira', experiences: 1, years: 3 },
    ])
  })
})
