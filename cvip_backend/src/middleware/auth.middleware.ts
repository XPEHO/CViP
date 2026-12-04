/** Access control applied server-side: session of each request, temporary password, capability of a route. */
import type { Request, RequestHandler } from 'express'
import {
  AuthRequiredError,
  ForbiddenError,
  PasswordChangeRequiredError,
} from '../services/auth.errors.ts'
import type { AuthService, AuthUser } from '../services/auth.service.ts'
import { can } from '../services/permissions.ts'
import type { Capability } from '../services/permissions.ts'
import { readSessionCookie } from './session-cookie.ts'

/** Middleware factory: valid session of an active account, user placed on `req.user`. */
export const createRequireSession =
  (service: AuthService): RequestHandler =>
  async (req, _res, next) => {
    const token = readSessionCookie(req)
    if (!token) throw new AuthRequiredError()
    req.user = await service.authenticate(token)
    next()
  }

/** Refuses a user who must still change their temporary password; place it after the session guard. */
export const requirePasswordChanged: RequestHandler = (req, _res, next) => {
  if (currentUser(req).mustChangePassword) throw new PasswordChangeRequiredError()
  next()
}

/** Restricts a route to the users holding the capability; place it after the session guard. */
export const requireCapability =
  (capability: Capability): RequestHandler =>
  (req, _res, next) => {
    if (!can(currentUser(req), capability)) throw new ForbiddenError()
    next()
  }

/** Signed-in user of a request that went through the session guard. */
export const currentUser = (req: Request): AuthUser => {
  if (!req.user) throw new AuthRequiredError()
  return req.user
}
