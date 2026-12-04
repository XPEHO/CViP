/** What the experiences of the CV say about each skill: how many cite it, over how long, and which are not declared yet. */
import type { CvContent } from '@/api/cv/cv.api'
import { skillKey } from '@/services/skills'
import { countOf } from '@/services/text'

/** Use of a skill in the experiences of the CV. */
export interface SkillUsage {
  /** Experiences whose technical environment cites the skill. */
  experiences: number
  /** Months covered by those experiences, overlaps counted once. */
  months: number
}

/** Skill cited by experiences but not declared in the CV. */
export interface SkillSuggestion {
  name: string
  experiences: number
  /** Whole years of practice, `null` under one year. */
  years: number | null
}

/** Month number of a `YYYY-MM-DD` date, so that consecutive months follow each other. */
const monthOf = (date: string): number =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

/** Months covered by `[start, end)` intervals, overlaps counted once. */
function coveredMonths(intervals: [number, number][]): number {
  let total = 0
  let reached = -Infinity
  for (const [start, end] of [...intervals].sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, end - Math.max(start, reached))
    reached = Math.max(reached, end)
  }
  return total
}

/** Whole years of a number of months, rounded to the nearest. */
const yearsOf = (months: number): number => Math.round(months / 12)

/** Use of each skill cited by the experiences, by skill key; an ongoing experience runs to `today` (`YYYY-MM-DD`). */
export function skillUsage(
  content: Pick<CvContent, 'experiences'>,
  today: string,
): Map<string, SkillUsage> {
  const byKey = new Map<string, { experiences: number; intervals: [number, number][] }>()
  for (const experience of content.experiences) {
    const start = monthOf(experience.start_date)
    // The month of the end date counts: an experience from January to March lasts three months.
    const end = monthOf(experience.end_date ?? today) + 1
    // An experience cited twice with the same skill counts once.
    for (const name of new Set(experience.skills.map(skillKey))) {
      if (!name) continue
      const entry = byKey.get(name) ?? { experiences: 0, intervals: [] }
      entry.experiences += 1
      if (end > start) entry.intervals.push([start, end])
      byKey.set(name, entry)
    }
  }
  return new Map(
    [...byKey].map(([name, entry]) => [
      name,
      { experiences: entry.experiences, months: coveredMonths(entry.intervals) },
    ]),
  )
}

/** Use written out, e.g. `Dans 2 expériences, 3 ans`. */
export function usageText({ experiences, months }: SkillUsage): string {
  const count = `Dans ${countOf(experiences, 'expérience', 'expériences')}`
  if (months === 0) return count
  const years = yearsOf(months)
  return `${count}, ${years === 0 ? 'moins d’un an' : countOf(years, 'an', 'ans')}`
}

/** Skills of the experiences not declared in the CV, the most cited first; each keeps its first spelling. */
export function suggestedSkills(
  content: Pick<CvContent, 'experiences' | 'skills'>,
  usage: ReadonlyMap<string, SkillUsage>,
): SkillSuggestion[] {
  const declared = new Set(content.skills.map((skill) => skillKey(skill.name)))
  const names = new Map<string, string>()
  for (const name of content.experiences.flatMap((experience) => experience.skills)) {
    const key = skillKey(name)
    if (key && !declared.has(key) && !names.has(key)) names.set(key, name.trim())
  }
  return [...names]
    .map(([key, name]) => {
      const { experiences, months } = usage.get(key) ?? { experiences: 0, months: 0 }
      const years = yearsOf(months)
      return { name, experiences, years: years > 0 ? years : null }
    })
    .sort((a, b) => b.experiences - a.experiences || a.name.localeCompare(b.name, 'fr'))
}
