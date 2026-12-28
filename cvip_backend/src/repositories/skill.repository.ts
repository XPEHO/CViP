/** Skill repository: raw SQL exceptions to move references and to search by name. */
import { In, IsNull } from 'typeorm'
import type { DataSource, EntityManager } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import { Skill } from '../entities/Skill.ts'
import { User } from '../entities/User.ts'
import { createMergeOperations, createReferentialRepository } from './referential.repository.ts'
import type { MergeableReferentialRepository, ReferentialSpec } from './referential.repository.ts'
import { moveSkillLinks } from './skill-links.ts'

/** What a skill created from a typed name starts with. */
export interface NewSkill {
  categoryId?: string | null
  createdBy?: string
  needsReview?: boolean
}

/** Skill waiting for a check, with the name of who created it. */
export interface SkillToReview {
  id: string
  name: string
  authorName: string | null
  /** Consultant sheet of the creator, `null` for an account without one. */
  authorConsultantId: string | null
}

/** Skill repository, with resolution of a free-text entry to the canonical item. */
export interface SkillRepository extends MergeableReferentialRepository<Skill> {
  /** Canonical item matching a name (its own name or the name of a merged item). */
  findCanonicalByName: (name: string) => Promise<Skill | null>
  /** Creates the skill if the name is free; returns `null` if it already exists (even concurrently). */
  insertIfAbsent: (name: string, values?: NewSkill) => Promise<Skill | null>
  /** Skills waiting for a check, the oldest first. */
  listToReview: () => Promise<SkillToReview[]>
  setCategory: (ids: string[], categoryId: string | null) => Promise<void>
}

const spec: ReferentialSpec<Skill> = {
  entity: Skill,
  table: 'skill',
  searchColumns: ['name'],
  orderBy: (alias) => [`lower(${alias}.name)`],
  countsUse: true,
}

/** Moves the usages of `sourceId` to `targetId`; raw SQL because conflicting rows must be merged. */
const moveReferences = async (manager: EntityManager, sourceId: string, targetId: string) => {
  // CVs holding both skills: keep a single row, with the best level,
  // the greatest number of years and the best position.
  await manager.query(
    `UPDATE cv_skill t SET
       level_id = (SELECT l.id FROM skill_level l WHERE l.id IN (t.level_id, s.level_id) ORDER BY l.rank DESC LIMIT 1),
       years = greatest(t.years, s.years),
       position = least(t.position, s.position)
     FROM cv_skill s
     WHERE t.skill_id = $2 AND s.skill_id = $1 AND s.cv_id = t.cv_id`,
    [sourceId, targetId],
  )
  await manager.query(
    `DELETE FROM cv_skill s USING cv_skill t
     WHERE s.skill_id = $1 AND t.skill_id = $2 AND t.cv_id = s.cv_id`,
    [sourceId, targetId],
  )
  await manager.query('UPDATE cv_skill SET skill_id = $2 WHERE skill_id = $1', [sourceId, targetId])

  await manager.query(
    `DELETE FROM cv_experience_skill s USING cv_experience_skill t
     WHERE s.skill_id = $1 AND t.skill_id = $2 AND t.experience_id = s.experience_id`,
    [sourceId, targetId],
  )
  await manager.query('UPDATE cv_experience_skill SET skill_id = $2 WHERE skill_id = $1', [
    sourceId,
    targetId,
  ])

  await moveSkillLinks(manager, sourceId, targetId)
}

/** Creates the skill repository. */
export const createSkillRepository = (dataSource: DataSource): SkillRepository => {
  const base = createReferentialRepository(dataSource, spec, { mergeable: true })
  const merge = createMergeOperations(dataSource, spec, moveReferences)

  return {
    ...base,
    ...merge,

    // Raw SQL exception: join on the canonical item (its own name or a merged name).
    findCanonicalByName: async (name) => {
      const rows: { id: string }[] = await dataSource.query(
        `SELECT c.id FROM skill s
         JOIN skill c ON c.id = coalesce(s.merged_into_id, s.id)
         WHERE lower(s.name) = lower($1)`,
        [name],
      )
      return rows[0] ? base.findById(rows[0].id) : null
    },

    setCategory: async (ids, categoryId) => {
      // A merged duplicate is listed nowhere: only the canonical items take the category.
      if (ids.length > 0)
        await dataSource
          .getRepository(Skill)
          .update({ id: In(ids), mergedIntoId: IsNull() }, { categoryId })
    },

    listToReview: () =>
      dataSource
        .getRepository(Skill)
        .createQueryBuilder('s')
        .leftJoin(User, 'u', 'u.id = s.createdBy')
        .leftJoin(Consultant, 'c', 'c.id = u.consultantId')
        .select('s.id', 'id')
        .addSelect('s.name', 'name')
        .addSelect(`coalesce(u.name, c.first_name || ' ' || c.last_name, u.email)`, 'authorName')
        .addSelect('c.id', 'authorConsultantId')
        .where('s.needsReview AND s.active AND s.mergedIntoId IS NULL')
        .orderBy('s.createdAt')
        .getRawMany<SkillToReview>(),

    insertIfAbsent: async (name, values = {}) => {
      const result = await dataSource
        .createQueryBuilder()
        .insert()
        .into(Skill)
        .values({ name, ...values })
        .orIgnore()
        .returning('id')
        .execute()
      const created = (result.raw as { id: string }[])[0]
      return created ? base.findById(created.id) : null
    },
  }
}
