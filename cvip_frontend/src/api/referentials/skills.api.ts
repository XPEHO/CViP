/** Skill referential calls: suggestions while typing a skill. */
import { request } from '../core/http-client'

/** Skill of the referential, as suggested by the API (merged duplicates resolve to their canonical skill). */
export interface SkillSuggestion {
  id: string
  name: string
  kind: 'technical' | 'functional'
  category: string | null
}

/** Active skills whose name contains the query, those starting with it first. */
export const suggestSkills = (q: string, limit = 8): Promise<SkillSuggestion[]> =>
  request(`/skills/suggest?q=${encodeURIComponent(q)}&limit=${limit}`)
