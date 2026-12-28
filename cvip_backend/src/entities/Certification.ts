/** Entity of a certification of the referential. */
import { Column, Entity, VirtualColumn } from 'typeorm'
import { MergeableReferential } from './MergeableReferential.ts'

/** Certification (table `certification`), identified by its name and its organization. */
@Entity({ name: 'certification' })
export class Certification extends MergeableReferential {
  @Column({ type: 'text' })
  name!: string

  @Column({ type: 'text', nullable: true })
  organization!: string | null

  /** Active consultants whose master CV holds it. */
  @VirtualColumn({
    type: 'int',
    // Read only where it is shown: the lists of the referential.
    select: false,
    query: (alias) =>
      `SELECT count(DISTINCT c.id)::int FROM cv_certification u
       JOIN master_cv cv ON cv.id = u.cv_id JOIN consultant c ON c.id = cv.consultant_id AND c.active
       WHERE (u.certification_id = ${alias}.id OR lower(u.title) = lower(${alias}.name))`,
  })
  consultantCount!: number
}
