/** Authentication of the internal users and management of their accounts by HR and administrators. */
import type { User } from '../entities/User.ts'
import type { UserRole } from '../entities/roles.ts'
import type {
  AccountContact,
  ConsultantNames,
  UserRepository,
} from '../repositories/user.repository.ts'
import { attemptPolicy } from './attempts.ts'
import {
  AdministratorExistsError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidCurrentPasswordError,
  InvalidRolesError,
  InvalidSessionError,
  TemporaryPasswordExpiredError,
  UserNotFoundError,
  WeakPasswordError,
} from './auth.errors.ts'
import { can } from './permissions.ts'
import type { Capability } from './permissions.ts'

/** Validity of a temporary password given by HR or an administrator. */
export const TEMPORARY_PASSWORD_VALIDITY_MS = 72 * 60 * 60 * 1000

/** Identity carried by a session and placed on each authenticated request. */
export interface AuthUser {
  id: string
  email: string
  /** Name of the account, else the one of its consultant record; `null` when neither is known. */
  name: string | null
  roles: UserRole[]
  consultantId: string | null
  mustChangePassword: boolean
}

/** Cryptographic primitives, injected so the service stays testable without bcrypt or JWT. */
export interface AuthCrypto {
  hashPassword: (password: string) => Promise<string>
  verifyPassword: (password: string, hash: string) => Promise<boolean>
  spendPasswordCheck: (password: string) => Promise<void>
  generatePassword: () => string
  passwordWeaknesses: (password: string) => string[]
  signSession: (payload: { sub: string; sv: number }) => string
  readSession: (token: string) => { sub: string; sv: number } | null
}

/** A new or reset account and its temporary password, shown once to HR. */
export interface TemporaryCredentials {
  user: User
  temporaryPassword: string
}

/** Values of an account created by HR or an administrator. */
export interface AccountRequest extends AccountContact {
  email: string
  roles: UserRole[]
  consultant?: ConsultantNames
}

/** Changes applied to an existing account; at least one field is set. */
export interface AccountUpdate extends AccountContact {
  /** Login of the account; also the e-mail of its consultant record. */
  email?: string
  active?: boolean
  roles?: UserRole[]
  /** Names of the consultant record; both are required when the update adds the consultant role to an account without one. */
  firstName?: string
  lastName?: string
}

/** Authentication and account service. */
export interface AuthService {
  /** Opens a session; 5 failures from one client address lock that address only, for 15 minutes. */
  login: (
    email: string,
    password: string,
    clientAddress: string,
  ) => Promise<{ token: string; user: AuthUser }>
  /** User of a session token; throws `InvalidSessionError` if it is no longer valid. */
  authenticate: (token: string) => Promise<AuthUser>
  /** Ends every session of the user. */
  logout: (userId: string) => Promise<void>
  /** Changes the own password, which ends every session of the user. */
  changeOwnPassword: (userId: string, current: string, next: string) => Promise<AuthUser>
  /** New session of an active account, opened after its password changed. */
  openSession: (userId: string) => Promise<{ token: string; user: AuthUser }>
  listAccounts: (actor: AuthUser) => Promise<User[]>
  createAccount: (actor: AuthUser, request: AccountRequest) => Promise<TemporaryCredentials>
  resetPassword: (actor: AuthUser, userId: string) => Promise<TemporaryCredentials>
  /** Changes the state of an account, and its roles for an administrator. */
  updateAccount: (actor: AuthUser, userId: string, change: AccountUpdate) => Promise<User>
  /** Creates the first administrator with the password chosen by the operator; refused once an active administrator exists. */
  bootstrapAdministrator: (email: string, password: string) => Promise<User>
}

/** Public identity of an account. */
export const toAuthUser = (user: User): AuthUser => ({
  id: user.id,
  email: user.email,
  name: user.name ?? user.consultantName,
  roles: user.roles,
  consultantId: user.consultantId,
  mustChangePassword: user.mustChangePassword,
})

/** Throws unless the user has the capability. */
export const assertCan = (user: AuthUser, capability: Capability): void => {
  if (!can(user, capability)) throw new ForbiddenError()
}

/** Throws unless the user may read the CVs of this consultant: their own, or any for the roles that read them all. */
export const assertCanRead = (user: AuthUser, consultantId: string): void => {
  if (!can(user, 'readAllCvs') && user.consultantId !== consultantId) throw new ForbiddenError()
}

/**
 * Whether the actor may manage an account holding these roles: HR manages the consultant accounts,
 * the administrator every account.
 */
export const mayManageAccount = (actor: AuthUser, roles: readonly UserRole[]): boolean =>
  can(actor, 'manageAccounts') &&
  (can(actor, 'assignRoles') || roles.every((role) => role === 'consultant'))

/** Creates the authentication service. */
export const createAuthService = (
  repository: UserRepository,
  crypto: AuthCrypto,
  now: () => Date = () => new Date(),
): AuthService => {
  /** Session token of an account. */
  const sessionOf = (user: User) => ({
    token: crypto.signSession({ sub: user.id, sv: user.sessionVersion }),
    user: toAuthUser(user),
  })

  /** New temporary password for an account, valid for a limited time. */
  const issueTemporaryPassword = async () => {
    const temporaryPassword = crypto.generatePassword()
    return {
      temporaryPassword,
      passwordHash: await crypto.hashPassword(temporaryPassword),
      temporaryPasswordExpiresAt: new Date(now().getTime() + TEMPORARY_PASSWORD_VALIDITY_MS),
    }
  }

  /** Throws unless the actor may manage an account holding these roles. */
  const assertMayManage = (actor: AuthUser, roles: readonly UserRole[]) => {
    if (!mayManageAccount(actor, roles)) throw new ForbiddenError()
  }

  /** Throws unless the password follows the policy. */
  const assertStrong = (password: string) => {
    const reasons = crypto.passwordWeaknesses(password)
    if (reasons.length > 0) throw new WeakPasswordError(reasons)
  }

  return {
    login: async (email, password, clientAddress) => {
      const user = await repository.findByEmailWithHash(email)
      // Unknown, disabled and locked accounts answer the same error in the same time: the response
      // never tells whether an account exists.
      if (
        !user?.active ||
        !(await repository.reserveLoginAttempt(user.id, clientAddress, attemptPolicy(now())))
      ) {
        await crypto.spendPasswordCheck(password)
        throw new InvalidCredentialsError()
      }
      if (!(await crypto.verifyPassword(password, user.passwordHash))) {
        throw new InvalidCredentialsError()
      }
      await repository.recordLoginSuccess(user.id, clientAddress)
      if (
        user.mustChangePassword &&
        user.temporaryPasswordExpiresAt &&
        user.temporaryPasswordExpiresAt < now()
      ) {
        throw new TemporaryPasswordExpiredError()
      }
      return sessionOf(user)
    },

    authenticate: async (token) => {
      const payload = crypto.readSession(token)
      if (!payload) throw new InvalidSessionError()
      const user = await repository.findById(payload.sub)
      // The token is stateless: the version check ends the sessions of a disabled, reset or logged-out account at once.
      if (!user?.active || user.sessionVersion !== payload.sv) throw new InvalidSessionError()
      return toAuthUser(user)
    },

    logout: (userId) => repository.endSessions(userId),

    changeOwnPassword: async (userId, current, next) => {
      const user = await repository.findByIdWithHash(userId)
      if (!user?.active) throw new InvalidSessionError()
      if (!(await crypto.verifyPassword(current, user.passwordHash))) {
        throw new InvalidCurrentPasswordError()
      }
      // Otherwise the temporary password, known to HR, would become final.
      if (next === current) {
        throw new WeakPasswordError(
          [],
          'Le nouveau mot de passe doit être différent du mot de passe actuel.',
        )
      }
      assertStrong(next)
      const updated = await repository.changePassword(userId, {
        passwordHash: await crypto.hashPassword(next),
        temporary: false,
        temporaryPasswordExpiresAt: null,
      })
      return toAuthUser(updated)
    },

    openSession: async (userId) => {
      const user = await repository.findById(userId)
      if (!user?.active) throw new InvalidSessionError()
      return sessionOf(user)
    },

    listAccounts: async (actor) => {
      assertCan(actor, 'manageAccounts')
      return repository.list()
    },

    createAccount: async (actor, request) => {
      assertMayManage(actor, request.roles)
      const { temporaryPassword, ...secret } = await issueTemporaryPassword()
      const user = await repository.create({ ...request, ...secret })
      return { user, temporaryPassword }
    },

    resetPassword: async (actor, userId) => {
      assertCan(actor, 'manageAccounts')
      const target = await repository.findById(userId)
      if (!target) throw new UserNotFoundError()
      assertMayManage(actor, target.roles)
      const { temporaryPassword, passwordHash, temporaryPasswordExpiresAt } =
        await issueTemporaryPassword()
      const user = await repository.changePassword(userId, {
        passwordHash,
        temporary: true,
        temporaryPasswordExpiresAt,
      })
      return { user, temporaryPassword }
    },

    updateAccount: async (actor, userId, change) => {
      assertCan(actor, 'manageAccounts')
      const target = await repository.findById(userId)
      if (!target) throw new UserNotFoundError()
      assertMayManage(actor, target.roles)
      if (change.active === false && actor.id === userId) throw new ForbiddenError()
      if (change.roles) {
        assertCan(actor, 'assignRoles')
        if (actor.id === userId) throw new ForbiddenError()
        const wantsConsultant = change.roles.includes('consultant')
        if (target.consultantId && !wantsConsultant)
          throw new InvalidRolesError(
            'Le rôle consultant ne peut pas être retiré d’un compte lié à un CV.',
          )
        if (!target.consultantId && wantsConsultant && !(change.firstName && change.lastName))
          throw new InvalidRolesError(
            'first_name et last_name sont obligatoires pour le rôle consultant',
          )
      }
      // One transaction: a failure never leaves the roles changed and the state not (or the reverse).
      const updated = await repository.updateAccount(userId, change, actor.id)
      if (!updated) throw new UserNotFoundError()
      return updated
    },

    bootstrapAdministrator: async (email, password) => {
      if (await repository.hasAdministrator()) throw new AdministratorExistsError()
      assertStrong(password)
      return repository.create({
        email,
        roles: ['admin'],
        passwordHash: await crypto.hashPassword(password),
        temporaryPasswordExpiresAt: null,
      })
    },
  }
}
