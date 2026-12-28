/** Calls about the categories that group the skills on the CVs. */
import { request } from '../core/http-client'

/** Category of the referential. */
export interface SkillCategory {
  id: string
  name: string
  name_en: string | null
  /** Skills of the referential in this category. */
  skill_count: number
}

/** Editable values of a category. */
export interface SkillCategoryValues {
  name: string
  name_en: string | null
}

/** Every category, in the order of the lists of choices. */
export const listSkillCategories = (): Promise<SkillCategory[]> => request('/skill-categories')

/** Adds a category after the others. */
export const createSkillCategory = (values: SkillCategoryValues): Promise<SkillCategory> =>
  request('/skill-categories', { method: 'POST', body: JSON.stringify(values) })

/** Renames a category. */
export const updateSkillCategory = (
  id: string,
  values: Partial<SkillCategoryValues>,
): Promise<SkillCategory> =>
  request(`/skill-categories/${id}`, { method: 'PATCH', body: JSON.stringify(values) })

/** Gives every category the order of `ids`. */
export const orderSkillCategories = (ids: string[]): Promise<SkillCategory[]> =>
  request('/skill-categories/order', { method: 'PUT', body: JSON.stringify({ ids }) })

/** Moves the skills of a category into another one and removes it. */
export const mergeSkillCategory = (id: string, targetId: string): Promise<SkillCategory> =>
  request(`/skill-categories/${id}/merge`, {
    method: 'POST',
    body: JSON.stringify({ target_id: targetId }),
  })

/** Removes an empty category. */
export const removeSkillCategory = (id: string): Promise<void> =>
  request(`/skill-categories/${id}`, { method: 'DELETE' })
