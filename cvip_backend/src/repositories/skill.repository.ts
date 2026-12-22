/** Skill repository: raw SQL exceptions to move references and to search by name; suggestions carry their use. */
import type { DataSource, EntityManager } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import { CvSkillRow, MasterCv } from '../entities/MasterCv.ts'
import { Skill } from '../entities/Skill.ts'
import { createMergeOperations, createReferentialRepository } from './referential.repository.ts'
import type { MergeableReferentialRepository, ReferentialSpec } from './referential.repository.ts'
import { moveSkillLinks } from './skill-links.ts'

/** Suggested skill, with the number of active consultants who declared it on their CV. */
export type SkillSuggestion = Skill & { consultantCount: number }

/** Skill repository, with resolution of a free-text entry to the canonical item. */
export interface SkillRepository extends MergeableReferentialRepository<Skill> {
  suggest: (q: string, limit: number) => Promise<SkillSuggestion[]>
  /** Canonical item matching a name (its own name or the name of a merged item). */
  findCanonicalByName: (name: string) => Promise<Skill | null>
  /** Creates the skill if the name is free; returns `null` if it already exists (even concurrently). */
  insertIfAbsent: (name: string) => Promise<Skill | null>
}

const spec: ReferentialSpec<Skill> = {
  entity: Skill,
  table: 'skill',
  searchColumns: ['name'],
  orderBy: (alias) => [`lower(${alias}.name)`],
}

/** Moves the usages of `sourceId` to `targetId`; raw SQL because conflicting rows must be merged. */
const moveReferences = async (manager: EntityManager, sourceId: string, targetId: string) => {
  // CVs holding both skills: keep a single row, with the best level,
  // the greatest number of years, the best position and either key mark.
  await manager.query(
    `UPDATE cv_skill t SET
       level_id = (SELECT l.id FROM skill_level l WHERE l.id IN (t.level_id, s.level_id) ORDER BY l.rank DESC LIMIT 1),
       years = greatest(t.years, s.years),
       is_key = t.is_key OR s.is_key,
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

    suggest: async (q, limit) => {
      const items = await merge.suggest(q, limit)
      if (items.length === 0) return []
      // Merged duplicates have no row left in `cv_skill`, and a CV holds a skill once.
      const counts = await dataSource
        .getRepository(CvSkillRow)
        .createQueryBuilder('cs')
        .innerJoin(MasterCv, 'cv', 'cv.id = cs.cv_id')
        .innerJoin(Consultant, 'c', 'c.id = cv.consultant_id AND c.active')
        .select('cs.skill_id', 'skill_id')
        .addSelect('count(*)::int', 'count')
        .where('cs.skill_id IN (:...ids)', { ids: items.map((item) => item.id) })
        .groupBy('cs.skill_id')
        .getRawMany<{ skill_id: string; count: number }>()
      const bySkill = new Map(counts.map((row) => [row.skill_id, row.count]))
      return items.map((item) =>
        Object.assign(item, { consultantCount: bySkill.get(item.id) ?? 0 }),
      )
    },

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

    insertIfAbsent: async (name) => {
      const result = await dataSource
        .createQueryBuilder()
        .insert()
        .into(Skill)
        .values({ name })
        .orIgnore()
        .returning('id')
        .execute()
      const created = (result.raw as { id: string }[])[0]
      return created ? base.findById(created.id) : null
    },
  }
}
