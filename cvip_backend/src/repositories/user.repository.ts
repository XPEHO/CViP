/** Access to the user accounts; creating a consultant account also creates its consultant record and master CV. */
import type { DataSource, EntityManager, QueryDeepPartialEntity } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import { MasterCv } from '../entities/MasterCv.ts'
import { LoginAttempt } from '../entities/PasswordAttempt.ts'
import { User } from '../entities/User.ts'
import type { UserRole } from '../entities/roles.ts'
import { UserDuplicateError } from '../services/auth.errors.ts'
import { isUniqueViolation } from '../utils/pg-error.ts'
import { clearAllAttempts, clearAttempts, reserveAttempt } from './attempts.ts'
import type { AttemptPolicy } from './attempts.ts'
import { revokeConsultantShares } from './share-revocation.ts'

/** Account with its password hash, read only for authentication. */
export type UserWithHash = User & { passwordHash: string }

/** Names of the consultant record created with a consultant account. */
export interface ConsultantNames {
  firstName: string
  lastName: string
}

/** Contact of an account, shown as the business engineer on the CVs it sends; `null` clears a field. */
export interface AccountContact {
  name?: string | null
  phone?: string | null
}

/** Values of a new account; without an expiry date, the password is final (not temporary). */
export interface NewUser extends AccountContact {
  email: string
  roles: UserRole[]
  passwordHash: string
  temporaryPasswordExpiresAt: Date | null
  /** Required for the consultant role: the consultant record created with the account. */
  consultant?: ConsultantNames
}

/** Password change: a temporary password must be changed at the next login. */
export interface PasswordChange {
  passwordHash: string
  temporary: boolean
  temporaryPasswordExpiresAt: Date | null
}

/** Changes of an account, applied together. */
export interface AccountChange extends AccountContact {
  email?: string
  roles?: UserRole[]
  /** Names of the consultant record, or of the one the roles create if the account has none yet. */
  firstName?: string
  lastName?: string
  active?: boolean
}

/** Account offered in a choice: its identifier and the name shown for it. */
export interface AccountOption {
  id: string
  name: string
}

/** SQL expression of the name shown for the account of this alias: its name, else its e-mail. */
export const accountLabel = (alias: string): string => `coalesce(${alias}.name, ${alias}.email)`

/** Whether an active account holding one of the roles has this identifier; the row stays locked against changes until the transaction ends. */
export const lockActiveWithRole = async (
  manager: EntityManager,
  id: string,
  roles: readonly UserRole[],
): Promise<boolean> =>
  (await manager
    .createQueryBuilder(User, 'u')
    .select('u.id')
    .where('u.id = :id AND u.active = true', { id })
    .andWhere('u.roles && CAST(:roles AS user_role[])', { roles })
    .setLock('pessimistic_read')
    .getOne()) !== null

/** Persistence operations of the accounts. */
export interface UserRepository {
  findByEmailWithHash: (email: string) => Promise<UserWithHash | null>
  findByIdWithHash: (id: string) => Promise<UserWithHash | null>
  findById: (id: string) => Promise<User | null>
  list: () => Promise<User[]>
  /** Whether an active administrator account exists. */
  hasAdministrator: () => Promise<boolean>
  /** Active accounts holding one of the roles, by name. */
  listActiveWithRoles: (roles: readonly UserRole[]) => Promise<AccountOption[]>
  create: (values: NewUser) => Promise<User>
  /** Counts a login attempt from this address before the password check; `false` while it is locked. */
  reserveLoginAttempt: (
    id: string,
    clientAddress: string,
    policy: AttemptPolicy,
  ) => Promise<boolean>
  recordLoginSuccess: (id: string, clientAddress: string) => Promise<void>
  /** Changes the password, lifts the login locks and ends the other sessions. */
  changePassword: (id: string, change: PasswordChange) => Promise<User>
  /** Ends every session of the account (logout). */
  endSessions: (id: string) => Promise<void>
  /**
   * Applies roles, state and contact fields in one transaction (all or nothing); disabling ends the sessions.
   * Returns `null` if the account does not exist.
   */
  updateAccount: (id: string, change: AccountChange, by: string) => Promise<User | null>
}

/** Subject of the login attempts. */
const LOGIN_SUBJECT = { property: 'userId', column: 'user_id' }

/** Creates the consultant record of an account and its empty master CV; returns the consultant id. */
const createConsultant = async (
  manager: EntityManager,
  names: ConsultantNames,
  email: string,
  active: boolean,
) => {
  const consultant = await manager.save(manager.create(Consultant, { ...names, email, active }))
  await manager.save(manager.create(MasterCv, { consultantId: consultant.id }))
  return consultant.id
}

/** Increments the session version: every token signed before is refused. */
const nextSessionVersion = { sessionVersion: () => 'session_version + 1' }

/**
 * The consultant record follows the account, in the same transaction. The record is written first: it holds
 * the lock that makes a concurrent write on their versions wait, then see them deactivated; the shares are
 * revoked after it, so that a share committed by such a write is revoked too.
 */
const writeConsultant = async (
  manager: EntityManager,
  { active, consultantId }: User,
  change: AccountChange,
  by: string,
): Promise<void> => {
  if (!consultantId) return
  if (change.active !== undefined && change.active !== active) {
    await manager.update(Consultant, { id: consultantId }, { active: change.active })
    if (!change.active) await revokeConsultantShares(manager, consultantId, by)
  }
  const { email, firstName, lastName } = change
  if (email || firstName || lastName)
    await manager.update(Consultant, { id: consultantId }, { email, firstName, lastName })
}

/** Values to write on an account; creates the consultant record that a new consultant role asks for. */
const accountValues = async (
  manager: EntityManager,
  user: User,
  { email, roles, firstName, lastName, name, phone, active }: AccountChange,
): Promise<QueryDeepPartialEntity<User>> => {
  const values: QueryDeepPartialEntity<User> = {}
  if (email) values.email = email
  if (roles) values.roles = roles
  if (roles?.includes('consultant') && !user.consultantId && firstName && lastName) {
    values.consultantId = await createConsultant(
      manager,
      { firstName, lastName },
      email ?? user.email,
      active ?? user.active,
    )
  }
  if (name !== undefined) values.name = name
  if (phone !== undefined) values.phone = phone
  if (active !== undefined) {
    values.active = active
    if (!active) Object.assign(values, nextSessionVersion)
  }
  return values
}

/** Creates the account repository. */
export const createUserRepository = (dataSource: DataSource): UserRepository => {
  const users = dataSource.getRepository(User)
  const attempts = dataSource.getRepository(LoginAttempt)
  /** Account with its hash, selected explicitly (the column is hidden by default). */
  const withHash = (where: string, value: string) =>
    users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where(where, { value })
      .getOne() as Promise<UserWithHash | null>
  /** Accounts with the names of their consultant record, which other reads leave out. */
  const accounts = (manager: EntityManager = dataSource.manager) =>
    manager.createQueryBuilder(User, 'u').addSelect(['u.firstName', 'u.lastName'])
  /** Account that has just been written, as the account screen shows it. */
  const account = (id: string, manager?: EntityManager) =>
    accounts(manager).where('u.id = :id', { id }).getOne()

  return {
    findByEmailWithHash: (email) => withHash('lower(u.email) = lower(:value)', email),
    findByIdWithHash: (id) => withHash('u.id = :value', id),
    findById: (id) => users.findOneBy({ id }),
    list: () => accounts().orderBy('u.email').getMany(),

    listActiveWithRoles: (roles) =>
      users
        .createQueryBuilder('u')
        .select('u.id', 'id')
        .addSelect(accountLabel('u'), 'name')
        .where('u.active = true')
        .andWhere('u.roles && CAST(:roles AS user_role[])', { roles })
        .orderBy(`lower(${accountLabel('u')})`)
        .getRawMany<AccountOption>(),

    hasAdministrator: async () =>
      (await users
        .createQueryBuilder('u')
        .where(`'admin' = ANY (u.roles)`)
        .andWhere('u.active')
        .getCount()) > 0,

    create: async (values) => {
      try {
        return await dataSource.transaction(async (manager) => {
          const consultantId = values.consultant
            ? await createConsultant(manager, values.consultant, values.email, true)
            : null
          const saved = await manager.save(
            manager.create(User, {
              email: values.email,
              name: values.name ?? null,
              phone: values.phone ?? null,
              roles: values.roles,
              passwordHash: values.passwordHash,
              consultantId,
              mustChangePassword: values.temporaryPasswordExpiresAt !== null,
              temporaryPasswordExpiresAt: values.temporaryPasswordExpiresAt,
              sessionVersion: 0,
              active: true,
            }),
          )
          return (await account(saved.id, manager))!
        })
      } catch (err) {
        if (isUniqueViolation(err)) throw new UserDuplicateError()
        throw err
      }
    },

    reserveLoginAttempt: (id, clientAddress, policy) =>
      reserveAttempt(attempts, LOGIN_SUBJECT, id, clientAddress, policy),
    recordLoginSuccess: (id, clientAddress) =>
      clearAttempts(attempts, LOGIN_SUBJECT, id, clientAddress),

    changePassword: async (id, change) => {
      await users.update(
        { id },
        {
          passwordHash: change.passwordHash,
          mustChangePassword: change.temporary,
          temporaryPasswordExpiresAt: change.temporaryPasswordExpiresAt,
          ...nextSessionVersion,
        },
      )
      // A reset by HR also unlocks the account: it is the way out for a user locked from their own address.
      await clearAllAttempts(attempts, LOGIN_SUBJECT, id)
      return (await account(id))!
    },

    endSessions: async (id) => {
      await users.update({ id }, nextSessionVersion)
    },

    updateAccount: async (id, change, by) => {
      const write = dataSource.transaction(async (manager) => {
        // The row lock serializes concurrent changes: two requests cannot both create a consultant record.
        const user = await manager.findOne(User, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        })
        if (!user) return null
        await writeConsultant(manager, user, change, by)
        const values = await accountValues(manager, user, change)
        if (Object.keys(values).length > 0) await manager.update(User, { id }, values)
        return account(id, manager)
      })
      try {
        return await write
      } catch (err) {
        if (isUniqueViolation(err)) throw new UserDuplicateError()
        throw err
      }
    },
  }
}
