/** Entity of a business sector of the referential. */
import { Column, Entity, VirtualColumn } from 'typeorm'
import { MergeableReferential } from './MergeableReferential.ts'

/** Business sector (table `sector`). */
@Entity({ name: 'sector' })
export class Sector extends MergeableReferential {
  @Column({ name: 'name_fr', type: 'text' })
  nameFr!: string

  @Column({ name: 'name_en', type: 'text', nullable: true })
  nameEn!: string | null

  /** Active consultants whose master CV holds it. */
  @VirtualColumn({
    type: 'int',
    // Read only where it is shown: the lists of the referential.
    select: false,
    query: (alias) =>
      `SELECT count(DISTINCT c.id)::int FROM cv_sector u
       JOIN master_cv cv ON cv.id = u.cv_id JOIN consultant c ON c.id = cv.consultant_id AND c.active
       WHERE u.sector_id = ${alias}.id`,
  })
  consultantCount!: number
}
