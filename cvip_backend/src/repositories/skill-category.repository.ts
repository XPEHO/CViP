/** Access to the skill categories; a category is emptied into another one before it goes. */
import { In, IsNull, Not } from 'typeorm'
import type { DataSource, EntityManager } from 'typeorm'
import { Skill } from '../entities/Skill.ts'
import { SkillCategory } from '../entities/SkillCategory.ts'
import { translateUniqueViolation } from './referential.repository.ts'

/** Names of a category. */
export interface CategoryValues {
  name: string
  nameEn?: string | null
}

/** Persistence operations of the categories. */
export interface SkillCategoryRepository {
  /** Every category, in the order of the lists. */
  list: () => Promise<SkillCategory[]>
  findById: (id: string) => Promise<SkillCategory | null>
  /** Adds a category after the others. */
  create: (values: CategoryValues) => Promise<SkillCategory>
  /** Returns `null` if the category does not exist. */
  update: (id: string, values: Partial<CategoryValues>) => Promise<SkillCategory | null>
  /** Gives the categories the order of `ids`; `false` unless they are exactly the existing ones. */
  reorder: (ids: string[]) => Promise<boolean>
  /** Moves the skills of `sourceId` to `targetId` and removes it; `false` if either is missing. */
  merge: (sourceId: string, targetId: string) => Promise<boolean>
  /** Removes a category no skill of the referential holds. */
  remove: (id: string) => Promise<'removed' | 'missing' | 'used'>
}

/** Locks every category until the transaction ends, so that concurrent changes of the list wait. */
const lockAll = (manager: EntityManager) =>
  manager
    .getRepository(SkillCategory)
    .createQueryBuilder('c')
    .setLock('pessimistic_write')
    .orderBy('c.id')
    .getMany()

/** Creates the category repository. */
export const createSkillCategoryRepository = (dataSource: DataSource): SkillCategoryRepository => {
  const categories = dataSource.getRepository(SkillCategory)
  /** Category by its identifier, `null` when there is none. */
  const findById = (id: string) => categories.findOneBy({ id })

  return {
    findById,
    list: () => categories.find({ order: { position: 'ASC', name: 'ASC' } }),

    create: async (values) => {
      try {
        const last = (await categories.maximum('position')) ?? 0
        const { identifiers } = await categories.insert({ ...values, position: last + 1 })
        return (await findById(identifiers[0]!.id as string))!
      } catch (err) {
        return translateUniqueViolation(err)
      }
    },

    update: async (id, values) => {
      try {
        const result = await categories.update({ id }, values)
        return result.affected ? findById(id) : null
      } catch (err) {
        return translateUniqueViolation(err)
      }
    },

    reorder: (ids) =>
      dataSource.transaction(async (manager) => {
        const existing = await lockAll(manager)
        if (existing.length !== ids.length || !existing.every(({ id }) => ids.includes(id)))
          return false
        // One after the other: a transaction holds a single connection.
        for (const [index, id] of ids.entries()) {
          await manager.update(SkillCategory, { id }, { position: index + 1 })
        }
        return true
      }),

    merge: (sourceId, targetId) =>
      dataSource.transaction(async (manager) => {
        const held = await manager.find(SkillCategory, {
          where: { id: In([sourceId, targetId]) },
          lock: { mode: 'pessimistic_write' },
        })
        if (held.length !== 2) return false
        await manager.update(Skill, { categoryId: sourceId }, { categoryId: targetId })
        await manager.delete(SkillCategory, { id: sourceId })
        return true
      }),

    remove: (id) =>
      dataSource.transaction(async (manager) => {
        const found = await manager.findOne(SkillCategory, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        })
        if (!found) return 'missing'
        const used = await manager.existsBy(Skill, { categoryId: id, mergedIntoId: IsNull() })
        if (used) return 'used'
        // Merged duplicates are listed nowhere: they just lose the category.
        await manager.update(
          Skill,
          { categoryId: id, mergedIntoId: Not(IsNull()) },
          { categoryId: null },
        )
        await manager.delete(SkillCategory, { id })
        return 'removed'
      }),
  }
}
