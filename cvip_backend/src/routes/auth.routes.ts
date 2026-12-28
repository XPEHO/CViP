/** Authentication (`/auth`) and account (`/users`) routes; the session guard is mounted by the application. */
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createAuthController } from '../controllers/auth.controller.ts'
import type { AuthService } from '../services/auth.service.ts'
import { sendError } from '../utils/api-error.ts'

/** Routers of the authentication: login (public), own session, and account management. */
export const createAuthRouters = (service: AuthService) => {
  /** Limits the login attempts per client address, all accounts together, on top of the per-account lock of that address. */
  const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      sendError(res, 'TOO_MANY_REQUESTS', 'Trop de tentatives de connexion, réessayez plus tard.')
    },
  })
  const controller = createAuthController(service)

  return {
    /** Login, the only authentication route served without a session. */
    loginRouter: Router().post('/auth/login', loginRateLimiter, controller.handleLogin),
    /** Own session: reachable with a temporary password, which it lets the user change. */
    sessionRouter: Router()
      .get('/auth/me', controller.handleMe)
      .patch('/auth/me/password', controller.handleChangePassword)
      .post('/auth/logout', controller.handleLogout),
    /** Account management (rights checked by the service). */
    accountRouter: Router()
      .get('/users', controller.handleListAccounts)
      .get('/users/permissions', controller.handleListRights)
      .post('/users', controller.handleCreateAccount)
      .post('/users/:id/reset-password', controller.handleResetPassword)
      .patch('/users/:id', controller.handleUpdateAccount),
  }
}
