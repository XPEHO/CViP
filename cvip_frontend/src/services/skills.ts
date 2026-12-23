/** Skills of the master CV: grouping by category, edits that return a new content, duplicate check and texts. */
import type { CvContent, CvSkill } from '@/api/cv/cv.api'
import { moveItem, removeAt } from './list'

/** Skill of a CV with its position in it. */
export interface PlacedSkill {
  skill: CvSkill
  index: number
}

/** Skills of one category, in the order of the CV. */
export interface SkillGroup {
  category: string
  skills: PlacedSkill[]
}

/** Title of the skills without a category, the same as on the CV. */
export const OTHER_SKILLS = 'Autres compétences'

/** Highest rank of the skill scale. */
export const MAX_SKILL_LEVEL = 5

/** Most skill categories a version puts forward as tiles under the summary, as the server allows. */
export const MAX_FEATURED_CATEGORIES = 3

/** Skills named on the tile of a category: its first ones, as the renderer draws them. */
export const TILE_SKILLS = 3

/** Name compared without case or surrounding blanks, as the referential matches names. */
export const skillKey = (name: string): string => name.trim().toLocaleLowerCase('fr')

/** Content with the skill added at the end, its name trimmed. */
export function withSkill<T extends Pick<CvContent, 'skills'>>(content: T, skill: CvSkill): T {
  return { ...content, skills: [...content.skills, { ...skill, name: skill.name.trim() }] }
}

/** Skills grouped by category, categories in the order of their first skill. */
export function groupSkills(skills: readonly CvSkill[]): SkillGroup[] {
  const groups = new Map<string, PlacedSkill[]>()
  for (const [index, skill] of skills.entries()) {
    const category = skill.category ?? OTHER_SKILLS
    groups.set(category, [...(groups.get(category) ?? []), { skill, index }])
  }
  return [...groups].map(([category, placed]) => ({ category, skills: placed }))
}

/** Content with a skill of `category` moved from a rank to another of its group, the other skills keeping their places. */
export function withMovedSkill<T extends Pick<CvContent, 'skills'>>(
  content: T,
  category: string,
  from: number,
  to: number,
): T {
  const places = groupSkills(content.skills).find((group) => group.category === category)?.skills
  if (!places) return content
  const moved = moveItem(places, from, to - from)
  const skills = [...content.skills]
  for (const [rank, { index }] of places.entries()) skills[index] = moved[rank]!.skill
  return { ...content, skills }
}

/** Content with the whole `category` moved by `delta` among the groups, its skills then next to each other. */
export function withMovedCategory<T extends Pick<CvContent, 'skills'>>(
  content: T,
  category: string,
  delta: number,
): T {
  const groups = groupSkills(content.skills)
  const from = groups.findIndex((group) => group.category === category)
  const skills = moveItem(groups, from, delta).flatMap((group) =>
    group.skills.map(({ skill }) => skill),
  )
  return { ...content, skills }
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
