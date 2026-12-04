/** Entities of the password attempts, counted per client address so a lock only blocks that address. */
import { Column, Entity, PrimaryColumn } from 'typeorm'

/** Failed logins on an account from one client address (table `login_attempt`). */
@Entity({ name: 'login_attempt' })
export class LoginAttempt {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string

  /** SHA-256 fingerprint of the client address: the address itself is never stored. */
  @PrimaryColumn({ name: 'client_key', type: 'text' })
  clientKey!: string

  @Column({ name: 'failed_attempts', type: 'smallint' })
  failedAttempts!: number

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null

  @Column({ name: 'last_attempt_at', type: 'timestamptz' })
  lastAttemptAt!: Date
}

/** Wrong passwords on a recipient's personal link from one client address (table `share_attempt`). */
@Entity({ name: 'share_attempt' })
export class ShareAttempt {
  @PrimaryColumn({ name: 'recipient_id', type: 'uuid' })
  recipientId!: string

  /** SHA-256 fingerprint of the client address: the address itself is never stored. */
  @PrimaryColumn({ name: 'client_key', type: 'text' })
  clientKey!: string

  @Column({ name: 'failed_attempts', type: 'smallint' })
  failedAttempts!: number

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null

  @Column({ name: 'last_attempt_at', type: 'timestamptz' })
  lastAttemptAt!: Date
}
