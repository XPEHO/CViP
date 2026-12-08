/** Skill scale calls: the levels and their names. */
import { request } from '../core/http-client'
import { referentialApi } from './referential.api'

/** Level of the skill scale; `rank` is the level stored on a CV skill. */
export interface SkillLevel {
  id: string
  label_fr: string
  label_en: string | null
  rank: number
  active: boolean
}

/** Names of a level; its rank stays where it is, the CVs showing the scale from 1 to 5. */
export interface SkillLevelValues {
  label_fr: string
  label_en: string | null
}

/** Active levels of the scale, by rank. */
export const listSkillLevels = (): Promise<SkillLevel[]> => request('/skill-levels?active=true')

/** Administration of the scale: every level, by rank. */
export const skillLevelsAdmin = referentialApi<SkillLevel, SkillLevelValues>('/skill-levels', {
  mergeable: false,
})
