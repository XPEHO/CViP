/** Entity of a technical or functional skill of the referential. */
import { Column, Entity, VirtualColumn } from 'typeorm'
import { MergeableReferential } from './MergeableReferential.ts'

/** Values of the PostgreSQL enumeration `skill_kind`. */
export const SKILL_KINDS = ['technical', 'functional'] as const

/** Kind of a skill. */
export type SkillKind = (typeof SKILL_KINDS)[number]

/** Skill of the referential (table `skill`). */
@Entity({ name: 'skill' })
export class Skill extends MergeableReferential {
  @Column({ type: 'text' })
  name!: string

  @Column({ type: 'enum', enum: SKILL_KINDS, enumName: 'skill_kind' })
  kind!: SkillKind

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  categoryId!: string | null

  /** Created by someone who does not manage the referentials, and not yet checked. */
  @Column({ name: 'needs_review', type: 'boolean', default: false })
  needsReview!: boolean

  /** Account that created it; read only for the list of the skills to check. */
  @Column({ name: 'created_by', type: 'uuid', nullable: true, select: false })
  createdBy!: string | null

  /** Name of its category, `null` without one. */
  @VirtualColumn({
    type: 'text',
    query: (alias) => `SELECT c.name FROM skill_category c WHERE c.id = ${alias}.category_id`,
  })
  category!: string | null

  /** Active consultants whose master CV holds it. */
  @VirtualColumn({
    type: 'int',
    // Read only where it is shown: the lists of the referential.
    select: false,
    query: (alias) =>
      `SELECT count(DISTINCT c.id)::int FROM cv_skill u
       JOIN master_cv cv ON cv.id = u.cv_id JOIN consultant c ON c.id = cv.consultant_id AND c.active
       WHERE u.skill_id = ${alias}.id`,
  })
  consultantCount!: number
}
