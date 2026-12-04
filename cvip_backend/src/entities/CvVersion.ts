/** Entity of a commercial version of a CV. */
import type { CvContent, CvLayout } from 'cvip_cv_render'
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

/** Values of the PostgreSQL enumeration `cv_version_status`. */
export const CV_VERSION_STATUSES = ['draft', 'ready', 'sent', 'archived'] as const

/** Status of a commercial version. */
export type CvVersionStatus = (typeof CV_VERSION_STATUSES)[number]

/** Commercial version (table `cv_version`): frozen snapshot of the master CV and its layout. */
@Entity({ name: 'cv_version' })
export class CvVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'consultant_id', type: 'uuid' })
  consultantId!: string

  @Column({ type: 'text' })
  name!: string

  @Column({ type: 'enum', enum: CV_VERSION_STATUSES, enumName: 'cv_version_status' })
  status!: CvVersionStatus

  @Column({ type: 'jsonb' })
  content!: CvContent

  @Column({ type: 'jsonb' })
  layout!: CvLayout

  /** Format of `content` and `layout` (`CV_DOCUMENT_FORMAT` when written). */
  @Column({ name: 'document_format', type: 'smallint' })
  documentFormat!: number

  @Column({ name: 'source_updated_at', type: 'timestamptz' })
  sourceUpdatedAt!: Date

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
