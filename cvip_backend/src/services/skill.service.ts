/** Skill service: common operations and resolution of a free-text entry. */
import type { Skill } from '../entities/Skill.ts'
import type { SkillRepository, SkillToReview } from '../repositories/skill.repository.ts'
import type { AuthUser } from './auth.service.ts'
import { can } from './permissions.ts'
import { ReferentialNotFoundError, SkillDisabledError } from './referential.errors.ts'
import { createMergeableReferentialService } from './referential.service.ts'
import type { MergeableReferentialService } from './referential.service.ts'

/** User who types a skill name. */
export type SkillAuthor = Pick<AuthUser, 'id' | 'roles'>

/** Skill service. */
export interface SkillService extends MergeableReferentialService<Skill> {
  /**
   * Returns the existing skill or creates it, in the category given; `created` is `true` for a creation. One
   * created by an author who does not manage the referentials waits for a check.
   */
  resolve: (
    name: string,
    author: SkillAuthor,
    categoryId?: string | null,
  ) => Promise<{ skill: Skill; created: boolean }>
  /** Skills waiting for a check, with who created each. */
  listToReview: () => Promise<SkillToReview[]>
  /** Gives one category, or none, to several skills. */
  setCategory: (ids: string[], categoryId: string | null) => Promise<void>
}

/** Creates the skill service. */
export const createSkillService = (repository: SkillRepository): SkillService => ({
  ...createMergeableReferentialService(repository),

  setCategory: (ids, categoryId) => repository.setCategory(ids, categoryId),

  listToReview: () => repository.listToReview(),

  // A merged name returns the canonical item; a disabled item cannot be reused.
  resolve: async (name, author, categoryId) => {
    let skill = await repository.findCanonicalByName(name)
    if (!skill) {
      const created = await repository.insertIfAbsent(name, {
        categoryId: categoryId ?? null,
        createdBy: author.id,
        needsReview: !can(author, 'writeReferentials'),
      })
      if (created) return { skill: created, created: true }
      // Created in the meantime by a concurrent request.
      skill = await repository.findCanonicalByName(name)
    }
    if (!skill) throw new ReferentialNotFoundError()
    if (!skill.active) throw new SkillDisabledError(skill.name)
    return { skill, created: false }
  },
})
