/** Entities of the sharing of a version: link, personal recipients and their views. */
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm'

/** Share of a version (table `share_link`); each recipient gets a personal link. */
@Entity({ name: 'share_link' })
export class ShareLink {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'version_id', type: 'uuid' })
  versionId!: string

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date

  @Column({ name: 'allow_download', type: 'boolean' })
  allowDownload!: boolean

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}

/** Named recipient of a share (table `share_recipient`); only hashes of the token and password are kept. */
@Entity({ name: 'share_recipient' })
export class ShareRecipient {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'link_id', type: 'uuid' })
  linkId!: string

  @Column({ type: 'text' })
  name!: string

  @Column({ type: 'text' })
  email!: string

  @Column({ name: 'token_hash', type: 'text', select: false })
  tokenHash!: string

  @Column({ name: 'password_hash', type: 'text', select: false })
  passwordHash!: string

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}

/** View of a shared CV by a recipient (table `share_view`). */
@Entity({ name: 'share_view' })
export class ShareView {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'recipient_id', type: 'uuid' })
  recipientId!: string

  @CreateDateColumn({ name: 'viewed_at', type: 'timestamptz' })
  viewedAt!: Date

  @Column({ type: 'boolean' })
  downloaded!: boolean

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null
}
