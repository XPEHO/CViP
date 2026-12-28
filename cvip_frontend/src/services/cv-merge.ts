/** Puts what was typed on a master CV back onto the version of it saved elsewhere meanwhile, rubric by rubric. */
import type { CvContent, CvExperience } from '@/api/cv/cv.api'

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

/** Experiences of `mine`, where a mission the commercial created meanwhile replaces the one the consultant had added, with the texts typed. */
function followCreated(
  base: CvExperience[],
  mine: CvExperience[],
  theirs: CvExperience[],
): CvExperience[] {
  /** Identifiers of the missions of a list. */
  const idsOf = (list: CvExperience[]) => new Set(list.map(({ mission }) => mission?.id))
  const [known, left] = [idsOf(base), idsOf(theirs)]
  const created = theirs.filter(({ mission }) => mission?.linked && !known.has(mission.id))
  return mine.map((typed) => {
    const id = typed.mission?.id
    const before = base.find(({ mission }) => id && mission?.id === id)
    if (!before || before.mission?.linked || left.has(id)) return typed
    // The mission created starts from the texts that were saved; its client and dates may have been corrected.
    const matches = created.filter(
      ({ description, mission }) =>
        description === before.description &&
        mission?.team_context === before.mission?.team_context,
    )
    const found = matches.find((e) => e.start_date === before.start_date) ?? matches[0]
    if (!found?.mission) return typed
    created.splice(created.indexOf(found), 1)
    return {
      ...found,
      description: typed.description,
      skills: typed.skills,
      mission: { ...found.mission, team_context: typed.mission?.team_context ?? null },
    }
  })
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
  if (content.experiences === mine.experiences)
    content.experiences = followCreated(base.experiences, mine.experiences, theirs.experiences)
  return { content, clashes }
}
