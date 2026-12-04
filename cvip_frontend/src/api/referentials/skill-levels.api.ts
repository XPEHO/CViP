/** Skill scale calls: the levels and their names. */
import { request } from '../core/http-client'

/** Level of the skill scale; `rank` is the level stored on a CV skill. */
export interface SkillLevel {
  id: string
  label_fr: string
  label_en: string | null
  rank: number
  active: boolean
}

/** Active levels of the scale, by rank. */
export const listSkillLevels = (): Promise<SkillLevel[]> => request('/skill-levels?active=true')
