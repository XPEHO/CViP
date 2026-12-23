/** Puts what was typed on a master CV back onto the version of it saved elsewhere meanwhile, rubric by rubric. */
import type { CvContent } from '@/api/cv/cv.api'

/** Words that name each rubric of a CV. */
export const RUBRIC_LABELS: Record<keyof CvContent, string> = {
  first_name: 'Prénom',
  last_name: 'Nom',
  job_title: 'Titre du CV',
  years_of_experience: 'Années d’expérience',
  summary: 'Synthèse',
  ai_expertise: 'Expertise IA',
  skills: 'Compétences',
  languages: 'Langues',
  education: 'Diplômes',
  certifications: 'Certifications',
  experiences: 'Parcours',
  sectors: 'Secteurs',
  interests: 'Centres d’intérêt',
}

/** Content of `theirs` with the rubrics `mine` changed since `base`; `clashes` names those `theirs` changed too. */
export function mergeCv(
  base: CvContent,
  mine: CvContent,
  theirs: CvContent,
): { content: CvContent; clashes: (keyof CvContent)[] } {
  const content = { ...theirs }
  const clashes: (keyof CvContent)[] = []
  /** Takes one rubric of `mine` when it was typed. */
  const merge = <K extends keyof CvContent>(rubric: K): void => {
    const typed = JSON.stringify(mine[rubric])
    const before = JSON.stringify(base[rubric])
    if (typed === before) return
    content[rubric] = mine[rubric]
    const other = JSON.stringify(theirs[rubric])
    if (other !== before && other !== typed) clashes.push(rubric)
  }
  for (const rubric of Object.keys(mine) as (keyof CvContent)[]) merge(rubric)
  return { content, clashes }
}
