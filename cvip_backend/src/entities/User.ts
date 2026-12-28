/** Entity of an internal user account. */
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VirtualColumn,
} from 'typeorm'
import { USER_ROLES } from './roles.ts'
import type { UserRole } from './roles.ts'

/** Internal user account (table `app_user`). */
@Entity({ name: 'app_user' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ type: 'text' })
  email!: string

  /** Full name, shown as the business engineer on the CVs this user sends. */
  @Column({ type: 'text', nullable: true })
  name!: string | null

  @Column({ type: 'text', nullable: true })
  phone!: string | null

  @Column({ name: 'password_hash', type: 'text', select: false })
  passwordHash!: string

  @Column({ type: 'enum', enum: USER_ROLES, enumName: 'user_role', array: true })
  roles!: UserRole[]

  @Column({ name: 'consultant_id', type: 'uuid', nullable: true })
  consultantId!: string | null

  /** Name on the consultant record of the account; `null` for an account without one. */
  @VirtualColumn({
    type: 'text',
    query: (alias) =>
      `SELECT c.first_name || ' ' || c.last_name FROM consultant c WHERE c.id = ${alias}.consultant_id`,
  })
  consultantName!: string | null

  /** First name on the consultant record of the account; `null` for an account without one. */
  @VirtualColumn({
    type: 'text',
    // Read with the accounts only, not on each authenticated request.
    select: false,
    query: (alias) => `SELECT c.first_name FROM consultant c WHERE c.id = ${alias}.consultant_id`,
  })
  firstName!: string | null

  /** Last name on the consultant record of the account; `null` for an account without one. */
  @VirtualColumn({
    type: 'text',
    // Read with the accounts only, not on each authenticated request.
    select: false,
    query: (alias) => `SELECT c.last_name FROM consultant c WHERE c.id = ${alias}.consultant_id`,
  })
  lastName!: string | null

  @Column({ name: 'must_change_password', type: 'boolean' })
  mustChangePassword!: boolean

  @Column({ name: 'temporary_password_expires_at', type: 'timestamptz', nullable: true })
  temporaryPasswordExpiresAt!: Date | null

  /** End of the latest lock still running from some client address, shown to HR; `null` when none. */
  @VirtualColumn({
    type: 'timestamptz',
    query: (alias) =>
      `SELECT max(a.locked_until) FROM login_attempt a WHERE a.user_id = ${alias}.id AND a.locked_until > now()`,
  })
  lockedUntil!: Date | null

  @Column({ name: 'session_version', type: 'integer' })
  sessionVersion!: number

  @Column({ type: 'boolean' })
  active!: boolean

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
