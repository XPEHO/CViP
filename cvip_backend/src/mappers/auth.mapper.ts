/** Reading of the authentication and account bodies, and JSON form of the accounts. */
import type { Request } from 'express'
import type { User } from '../entities/User.ts'
import { USER_ROLES } from '../entities/roles.ts'
import type { UserRole } from '../entities/roles.ts'
import type { AccountContact } from '../repositories/user.repository.ts'
import type { AccountRequest, AccountUpdate, AuthUser } from '../services/auth.service.ts'
import type { Capability } from '../services/permissions.ts'
import { validationError } from '../utils/api-error.ts'
import {
  normalizeName,
  parseBody,
  parseEmail,
  parseObject,
  parseText,
  PHONE_RE,
} from '../utils/validation.ts'

/** Body of the request as a record; rejects anything else. */
const bodyOf = (req: Request): Record<string, unknown> => parseObject(req.body ?? {}, 'body')

/** Required string kept as typed: passwords are never trimmed. */
const rawString = (body: Record<string, unknown>, key: string): string => {
  const value = body[key]
  if (typeof value !== 'string' || value === '') throw validationError(`${key} est obligatoire`)
  return value
}

/** Non-empty list of distinct known roles. */
const parseRoles = (value: unknown): UserRole[] => {
  if (!Array.isArray(value) || value.length === 0) throw validationError('roles est obligatoire')
  const roles = value.filter((role): role is UserRole => USER_ROLES.includes(role as UserRole))
  if (roles.length !== value.length) throw validationError('roles contient un rôle inconnu')
  if (new Set(roles).size !== roles.length) throw validationError('roles contient un doublon')
  return roles
}

/** Phone number as typed (digits, spaces, `+`, dots, dashes, brackets), `null` when empty. */
const parsePhone = (value: unknown): string | null => {
  if (value === null || value === '') return null
  if (typeof value !== 'string' || !PHONE_RE.test(value.trim())) {
    throw validationError('phone doit être un numéro de téléphone')
  }
  return normalizeName(value)
}

/** Contact fields of an account (`name`, `phone`), only those present in the body; `null` clears one. */
const parseContact = (body: Record<string, unknown>): AccountContact => {
  const contact: AccountContact = {}
  if (body.name !== undefined) contact.name = parseText(body.name, 'name')
  if (body.phone !== undefined) contact.phone = parsePhone(body.phone)
  return contact
}

/** Login body: `email` and `password`. */
export const getLogin = (req: Request): { email: string; password: string } => {
  const body = bodyOf(req)
  return { email: parseEmail(body.email), password: rawString(body, 'password') }
}

/** Password change body: `current_password` and `new_password`. */
export const getPasswordChange = (req: Request): { current: string; next: string } => {
  const body = bodyOf(req)
  return { current: rawString(body, 'current_password'), next: rawString(body, 'new_password') }
}

/** Account creation body; a consultant account needs `first_name` and `last_name`; `name` and `phone` are optional. */
export const getAccountRequest = (req: Request): AccountRequest => {
  const body = bodyOf(req)
  const roles = parseRoles(body.roles)
  const { first_name: firstName, last_name: lastName } = parseBody(
    { first_name: body.first_name, last_name: body.last_name },
    { first_name: { type: 'name' }, last_name: { type: 'name' } },
  ) as { first_name?: string; last_name?: string }
  const request: AccountRequest = { email: parseEmail(body.email), roles, ...parseContact(body) }
  if (roles.includes('consultant')) {
    if (!firstName || !lastName) throw validationError('first_name et last_name sont obligatoires')
    request.consultant = { firstName: normalizeName(firstName), lastName: normalizeName(lastName) }
  }
  return request
}

/** Body of an account update: `active`, `roles` (with `first_name` and `last_name` to add the consultant role), `name`, `phone`. */
export const getAccountUpdate = (req: Request): AccountUpdate => {
  const body = bodyOf(req)
  const {
    active,
    first_name: firstName,
    last_name: lastName,
  } = parseBody(
    { active: body.active, first_name: body.first_name, last_name: body.last_name },
    { active: { type: 'boolean' }, first_name: { type: 'name' }, last_name: { type: 'name' } },
  ) as { active?: boolean; first_name?: string; last_name?: string }
  const update: AccountUpdate = parseContact(body)
  if (active !== undefined) update.active = active
  if (body.roles !== undefined) update.roles = parseRoles(body.roles)
  if (firstName && lastName)
    update.consultant = { firstName: normalizeName(firstName), lastName: normalizeName(lastName) }
  if (Object.keys(update).length === 0)
    throw validationError('active, roles, name ou phone est obligatoire')
  return update
}

/** JSON of the signed-in user, with the capabilities the frontend shows or hides screens by. */
export const toAuthUserResponse = (user: AuthUser, capabilities: Capability[]) => ({
  id: user.id,
  email: user.email,
  roles: user.roles,
  consultant_id: user.consultantId,
  must_change_password: user.mustChangePassword,
  capabilities,
})

/** JSON of an account, as listed for HR and administrators; `manageable` tells whether the reader may act on it. */
export const toAccountResponse = (user: User, manageable: boolean) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  phone: user.phone,
  roles: user.roles,
  consultant_id: user.consultantId,
  active: user.active,
  must_change_password: user.mustChangePassword,
  temporary_password_expires_at: user.temporaryPasswordExpiresAt,
  locked_until: user.lockedUntil,
  created_at: user.createdAt,
  manageable,
})
