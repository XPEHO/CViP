/** Entity of a skill category of the referential. */
import { Column, Entity, PrimaryGeneratedColumn, VirtualColumn } from 'typeorm'

/** Category grouping the skills on the CVs (table `skill_category`). */
@Entity({ name: 'skill_category' })
export class SkillCategory {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ type: 'text' })
  name!: string

  @Column({ name: 'name_en', type: 'text', nullable: true })
  nameEn!: string | null

  /** Place in the lists of choices; the CVs keep the order chosen by each consultant. */
  @Column({ type: 'integer', select: false })
  position!: number

  /** Skills of the referential in this category, merged duplicates left out. */
  @VirtualColumn({
    type: 'int',
    query: (alias) =>
      `SELECT count(*)::int FROM skill s WHERE s.category_id = ${alias}.id AND s.merged_into_id IS NULL`,
  })
  skillCount!: number
}
