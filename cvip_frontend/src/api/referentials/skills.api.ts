/** Skill referential calls: suggestions while typing a skill, and administration of the referential. */
import { request } from '../core/http-client'
import { referentialApi } from './referential.api'

/** Kind of a skill. */
export type SkillKind = 'technical' | 'functional'

/** Labels of the skill kinds, in the order of the choice lists. */
export const SKILL_KIND_LABELS: Record<SkillKind, string> = {
  technical: 'Technique',
  functional: 'Fonctionnelle',
}

/** What every answer about a referential skill holds. */
interface SkillFields {
  id: string
  name: string
  kind: SkillKind
  category: string | null
}

/** Skill of the referential, as suggested by the API (merged duplicates resolve to their canonical skill). */
export interface SkillSuggestion extends SkillFields {
  /** Active consultants who declared it on their master CV. */
  consultant_count: number
}

/** Skill of the referential; a merged duplicate points to its canonical skill and stays disabled. */
export interface Skill extends SkillFields {
  active: boolean
  merged_into_id: string | null
}

/** Editable values of a skill; an empty category groups it under « Autres compétences » on the CV. */
export interface SkillValues {
  name: string
  kind: SkillKind
  category: string | null
}

/** Active skills whose name contains the query, those starting with it first. */
export const suggestSkills = (q: string, limit = 8): Promise<SkillSuggestion[]> =>
  request(`/skills/suggest?q=${encodeURIComponent(q)}&limit=${limit}`)

/** Names of the suggested skills, for a field that takes a name. */
export const suggestSkillNames = async (q: string): Promise<string[]> =>
  (await suggestSkills(q)).map((skill) => skill.name)

/** Administration of the skills referential. */
export const skillsAdmin = referentialApi<Skill, SkillValues>('/skills', { mergeable: true })
