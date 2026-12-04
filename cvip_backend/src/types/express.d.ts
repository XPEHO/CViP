import type { AuthUser } from '../services/auth.service.ts'

declare global {
  namespace Express {
    /** Express request, extended with the signed-in user. */
    interface Request {
      /** Signed-in user, set by the session guard (`createRequireSession`). */
      user?: AuthUser
    }
  }
}
