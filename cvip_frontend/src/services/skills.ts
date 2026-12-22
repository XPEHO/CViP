/** Skills of the master CV: edits that return a new content, duplicate check and level text. */
import type { CvContent, CvSkill } from '@/api/cv/cv.api'
import { putAt, removeAt } from './list'

/** Skill being added or edited. */
export interface SkillDraft {
  name: string
  level: number | null
  years: number | null
}

/** Highest rank of the skill scale. */
export const MAX_SKILL_LEVEL = 5

/** Most skills a version puts forward, as the server allows: they are named in the line under the title. */
export const MAX_FEATURED_SKILLS = 5

/** Most skill categories a version puts forward as tiles under the summary, as the server allows. */
export const MAX_FEATURED_CATEGORIES = 3

/** Draft of a new skill. */
export const emptySkillDraft = (): SkillDraft => ({ name: '', level: null, years: null })

/** Draft of an existing skill of the CV. */
export function draftOfSkill(content: Pick<CvContent, 'skills'>, index: number): SkillDraft {
  const skill = content.skills[index]
  return { name: skill?.name ?? '', level: skill?.level ?? null, years: skill?.years ?? null }
}

/** Name compared without case or surrounding blanks, as the referential matches names. */
export const skillKey = (name: string): string => name.trim().toLocaleLowerCase('fr')

/** Whether another skill of the CV (not the one at `except`) already has this name. */
export function hasSkill(
  content: Pick<CvContent, 'skills'>,
  name: string,
  except: number | null,
): boolean {
  return content.skills.some((skill, i) => i !== except && skillKey(skill.name) === skillKey(name))
}

/** Content with the draft added at the end, or replacing the skill at `index`. */
export function withSkill<T extends Pick<CvContent, 'skills'>>(
  content: T,
  draft: SkillDraft,
  index: number | null,
): T {
  // Spread first: what the panel does not edit stays with the skill being modified.
  const skill: CvSkill = {
    ...(index === null ? {} : content.skills[index]),
    name: draft.name.trim(),
    level: draft.level,
    years: draft.years,
  }
  // The new name may belong to another category, which only the server knows.
  delete skill.category
  return { ...content, skills: putAt(content.skills, skill, index) }
}

/** Content without the skill at `index`. */
export function withoutSkill<T extends Pick<CvContent, 'skills'>>(content: T, index: number): T {
  return { ...content, skills: removeAt(content.skills, index) }
}

/** Level written out, so it never depends on the colour of the dots alone. */
export function levelText(level: number | null, labels: ReadonlyMap<number, string>): string {
  if (level === null) return 'Niveau non précisé'
  return labels.get(level) ?? `Niveau ${level}/${MAX_SKILL_LEVEL}`
}
