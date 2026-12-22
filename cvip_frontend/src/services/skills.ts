/** Skills of the master CV: grouping by category, edits that return a new content, duplicate check and texts. */
import type { CvContent, CvSkill } from '@/api/cv/cv.api'
import type { SkillSuggestion } from '@/api/referentials/skills.api'
import type { ComboboxOption } from '@/utils/combobox-option'
import { moveItem, putAt, removeAt } from './list'
import { countOf } from './text'

/** Skill being added or edited. */
export interface SkillDraft {
  name: string
  level: number | null
  years: number | null
}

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
const OTHER_SKILLS = 'Autres compétences'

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
  const skill: CvSkill = { name: draft.name.trim(), level: draft.level, years: draft.years }
  return { ...content, skills: putAt(content.skills, skill, index) }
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

/** Position of the skill before (`delta` -1) or after (1) the one at `index` in its category, `null` at the edge. */
export function skillNeighbour(
  skills: readonly CvSkill[],
  index: number,
  delta: number,
): number | null {
  for (const group of groupSkills(skills)) {
    const rank = group.skills.findIndex((placed) => placed.index === index)
    if (rank >= 0) return group.skills[rank + delta]?.index ?? null
  }
  return null
}

/** Content with the skills at `a` and `b` in each other's place: the other skills, so the groups, keep theirs. */
export function withSwappedSkills<T extends Pick<CvContent, 'skills'>>(
  content: T,
  a: number,
  b: number,
): T {
  const skills = [...content.skills]
  const [first, second] = [skills[a], skills[b]]
  if (first && second) {
    skills[a] = second
    skills[b] = first
  }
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

/** Referential skill as an option of a name field, told apart by its category and how many consultants declared it. */
export const skillOption = ({
  name,
  category,
  consultant_count,
}: Pick<SkillSuggestion, 'name' | 'category' | 'consultant_count'>): ComboboxOption => ({
  value: name,
  detail: `${category ?? OTHER_SKILLS} · ${countOf(consultant_count, 'consultant', 'consultants')}`,
})

/** Content without the skill at `index`. */
export function withoutSkill<T extends Pick<CvContent, 'skills'>>(content: T, index: number): T {
  return { ...content, skills: removeAt(content.skills, index) }
}

/** Level written out, so it never depends on the colour of the dots alone. */
export function levelText(level: number | null, labels: ReadonlyMap<number, string>): string {
  if (level === null) return 'Niveau non précisé'
  return labels.get(level) ?? `Niveau ${level}/${MAX_SKILL_LEVEL}`
}
