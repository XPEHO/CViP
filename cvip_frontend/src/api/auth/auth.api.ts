/** Authentication and account calls: login, logout, password change and account management by HR. */
import { request } from '../core/http-client'

/** Role of an internal user; an account may hold several. */
export type UserRole = 'consultant' | 'commercial' | 'manager' | 'hr' | 'admin'

/** Labels of the roles, as displayed. */
export const ROLE_LABELS: Record<UserRole, string> = {
  consultant: 'Consultant',
  commercial: 'Commercial',
  manager: 'Manager',
  hr: 'RH',
  admin: 'Administrateur',
}

/** Right given by the roles, computed by the server (mirror of its access table). */
export type Capability =
  | 'readAllCvs'
  | 'editAnyMasterCv'
  | 'writeVersions'
  | 'manageAccounts'
  | 'assignRoles'
  | 'manageClients'
  | 'manageProjects'
  | 'readMissions'
  | 'writeReferentials'
  | 'manageSettings'

/** Signed-in user. */
export interface SessionUser {
  id: string
  email: string
  /** Name of the account or of its consultant record; `null` when neither is known. */
  name: string | null
  roles: UserRole[]
  consultant_id: string | null
  must_change_password: boolean
  /** Rights of the user: the interface shows or hides its screens and actions by them. */
  capabilities: Capability[]
}

/** Session opened by a login or a password change; its token stays in an HttpOnly cookie. */
export interface Session {
  user: SessionUser
}

/** Account as listed for HR and administrators. */
export interface Account {
  id: string
  email: string
  /** Name and phone shown as the business engineer on the CVs this account sends. */
  name: string | null
  /** First and last name of the consultant record; `null` for an account without one. */
  first_name: string | null
  last_name: string | null
  phone: string | null
  roles: UserRole[]
  consultant_id: string | null
  active: boolean
  must_change_password: boolean
  temporary_password_expires_at: string | null
  locked_until: string | null
  created_at: string
  /** Whether the signed-in user may reset, disable or edit this account. */
  manageable: boolean
}

/** Account just created or reset, with its temporary password shown once. */
export interface AccountWithPassword extends Account {
  temporary_password: string
}

/** Values of a new account. */
export interface NewAccount {
  email: string
  roles: UserRole[]
  first_name?: string
  last_name?: string
  name?: string | null
  phone?: string | null
}

/** Opens a session with an e-mail and a password. */
export const login = (email: string, password: string): Promise<Session> =>
  request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })

/** Identity of the signed-in user. */
export const getMe = (): Promise<SessionUser> => request('/auth/me')

/** Ends every session of the signed-in user on the server. */
export const logout = (): Promise<void> => request('/auth/logout', { method: 'POST' })

/** Changes the own password and returns the new session. */
export const changePassword = (currentPassword: string, newPassword: string): Promise<Session> =>
  request('/auth/me/password', {
    method: 'PATCH',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })

/** Every account. */
export const listAccounts = (): Promise<Account[]> => request('/users')

/** Creates an account with a temporary password. */
export const createAccount = (account: NewAccount): Promise<AccountWithPassword> =>
  request('/users', { method: 'POST', body: JSON.stringify(account) })

/** Gives a new temporary password to an account. */
export const resetPassword = (id: string): Promise<AccountWithPassword> =>
  request(`/users/${id}/reset-password`, { method: 'POST' })

/** Values of an account that can be changed; only those sent are written. */
export interface AccountChanges {
  email?: string
  active?: boolean
  roles?: UserRole[]
  first_name?: string
  last_name?: string
  name?: string | null
  phone?: string | null
}

/** Changes an account. */
export const updateAccount = (id: string, changes: AccountChanges): Promise<Account> =>
  request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(changes) })

/** Right of the access table of the server, with the roles that hold it. */
export interface Right {
  capability: Capability | 'editOwnCv'
  roles: UserRole[]
}

/** Every right and the roles that hold it. */
export const listRights = (): Promise<Right[]> => request('/users/permissions')
