/** What is left to fill in each part of the master CV, for « Compléter mon CV ». */
import type { CvContent } from '@/api/cv/cv.api'
import { RouteName } from '@/router/route-name'
import { isIncomplete } from './career'
import { skillUsage, suggestedSkills } from './skill-usage'

/** Part of the CV, the page that fills it, and what is missing there, `null` when nothing is. */
export interface CvPart {
  label: string
  route: RouteName
  /** Field of the page to show, when it is not at its top. */
  hash?: string
  todo: string | null
}

/** Words of a number of things left, `null` for none. */
const left = (count: number, words: string): string | null => (count ? `${count} ${words}` : null)

/** Skills without a level, else skills the experiences cite without the CV declaring them. */
function skillsTodo(content: CvContent, today: string): string | null {
  if (content.skills.length === 0) return 'Vide'
  const unrated = content.skills.filter((skill) => skill.level === null).length
  const cited = suggestedSkills(content, skillUsage(content, today)).length
  return left(unrated, 'sans niveau') ?? left(cited, 'à ajouter')
}

/** Parts of the CV in the order of the card; experiences run to `today` (`YYYY-MM-DD`). */
export function completionOf(content: CvContent, today: string): CvPart[] {
  const { experiences, education, certifications, languages } = content
  return [
    {
      label: 'Profil',
      route: RouteName.MyProfile,
      todo: content.summary.trim() ? null : 'Synthèse vide',
    },
    {
      label: 'Parcours',
      route: RouteName.MyCareer,
      todo: experiences.length
        ? left(experiences.filter(isIncomplete).length, 'à compléter')
        : 'Vide',
    },
    { label: 'Compétences', route: RouteName.MySkills, todo: skillsTodo(content, today) },
    {
      label: 'Formations et langues',
      route: RouteName.MyTraining,
      todo: education.length + certifications.length + languages.length ? null : 'Vide',
    },
    {
      label: 'Expertise IA',
      route: RouteName.MyProfile,
      hash: '#ai-expertise',
      todo: content.ai_expertise.trim() ? null : 'Vide',
    },
  ]
}
