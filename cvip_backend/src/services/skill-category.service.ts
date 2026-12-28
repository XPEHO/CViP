/** Skill category service: the list grouping the skills, its order, merges and removals. */
import type { SkillCategory } from '../entities/SkillCategory.ts'
import type {
  CategoryValues,
  SkillCategoryRepository,
} from '../repositories/skill-category.repository.ts'
import {
  ReferentialNotEmptyError,
  ReferentialNotFoundError,
  ReferentialOrderError,
} from './referential.errors.ts'

/** Operations on the categories. */
export interface SkillCategoryService {
  list: () => Promise<SkillCategory[]>
  create: (values: CategoryValues) => Promise<SkillCategory>
  update: (id: string, values: Partial<CategoryValues>) => Promise<SkillCategory>
  reorder: (ids: string[]) => Promise<SkillCategory[]>
  /** Returns the category that received the skills. */
  merge: (sourceId: string, targetId: string) => Promise<SkillCategory>
  remove: (id: string) => Promise<void>
}

/** Creates the category service. */
export const createSkillCategoryService = (
  repository: SkillCategoryRepository,
): SkillCategoryService => ({
  list: () => repository.list(),
  create: (values) => repository.create(values),

  update: async (id, values) => {
    const updated = await repository.update(id, values)
    if (!updated) throw new ReferentialNotFoundError()
    return updated
  },

  reorder: async (ids) => {
    if (!(await repository.reorder(ids))) throw new ReferentialOrderError()
    return repository.list()
  },

  merge: async (sourceId, targetId) => {
    if (!(await repository.merge(sourceId, targetId))) throw new ReferentialNotFoundError()
    return (await repository.findById(targetId))!
  },

  remove: async (id) => {
    const outcome = await repository.remove(id)
    if (outcome === 'missing') throw new ReferentialNotFoundError()
    if (outcome === 'used') throw new ReferentialNotEmptyError()
  },
})
