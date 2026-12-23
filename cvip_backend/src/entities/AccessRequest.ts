/** Entity of an access to a shared CV, asked by a colleague of a recipient. */
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm'

/** State of an access request. */
export type AccessRequestStatus = 'pending' | 'accepted' | 'refused'

/** Access request (table `access_request`); the person is erased once it is decided, only the decision stays. */
@Entity({ name: 'access_request' })
export class AccessRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  /** Recipient whose personal link was used to ask. */
  @Column({ name: 'recipient_id', type: 'uuid' })
  recipientId!: string

  @Column({ type: 'text', nullable: true })
  name!: string | null

  @Column({ type: 'text', nullable: true })
  email!: string | null

  @Column({ type: 'text', nullable: true })
  company!: string | null

  @Column({ type: 'text' })
  status!: AccessRequestStatus

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt!: Date | null

  @Column({ name: 'decided_by', type: 'uuid', nullable: true })
  decidedBy!: string | null
}
