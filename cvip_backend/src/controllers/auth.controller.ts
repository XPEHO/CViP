/** HTTP handlers of the login, the own session and the management of the accounts. */
import type { Request, RequestHandler } from 'express'
import type { User } from '../entities/User.ts'
import {
  getAccountRequest,
  getAccountUpdate,
  getLogin,
  getPasswordChange,
  toAccountResponse,
  toAuthUserResponse,
} from '../mappers/auth.mapper.ts'
import { clientAddressOf, getId } from '../mappers/http.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import { clearSessionCookie, setSessionCookie } from '../middleware/session-cookie.ts'
import { mayManageAccount } from '../services/auth.service.ts'
import { assertCan } from '../services/auth.service.ts'
import type { AuthService, AuthUser } from '../services/auth.service.ts'
import { capabilitiesOf, rightsByRole } from '../services/permissions.ts'

/** HTTP handlers of the authentication and accounts. */
export interface AuthController {
  handleLogin: RequestHandler
  handleMe: RequestHandler
  handleChangePassword: RequestHandler
  handleLogout: RequestHandler
  handleListAccounts: RequestHandler
  handleListRights: RequestHandler
  handleCreateAccount: RequestHandler
  handleResetPassword: RequestHandler
  handleUpdateAccount: RequestHandler
}

/** JSON of a signed-in user. */
const userJson = (user: AuthUser) => toAuthUserResponse(user, capabilitiesOf(user))

/** JSON of an account, as seen by the user of the request. */
const accountJson = (req: Request, account: User) =>
  toAccountResponse(account, mayManageAccount(currentUser(req), account.roles))

/** Creates the HTTP handlers of the authentication and accounts. */
export const createAuthController = (service: AuthService): AuthController => ({
  handleLogin: async (req, res) => {
    const { email, password } = getLogin(req)
    const { token, user } = await service.login(email, password, clientAddressOf(req))
    setSessionCookie(req, res, token)
    res.json({ user: userJson(user) })
  },

  handleMe: (req, res) => {
    res.json(userJson(currentUser(req)))
  },

  handleChangePassword: async (req, res) => {
    const { current, next } = getPasswordChange(req)
    const userId = currentUser(req).id
    await service.changeOwnPassword(userId, current, next)
    // The change ended every session, this one included: the user gets a new one.
    const { token, user } = await service.openSession(userId)
    setSessionCookie(req, res, token)
    res.json({ user: userJson(user) })
  },

  handleLogout: async (req, res) => {
    await service.logout(currentUser(req).id)
    clearSessionCookie(req, res)
    res.status(204).end()
  },

  handleListAccounts: async (req, res) => {
    res.json((await service.listAccounts(currentUser(req))).map((user) => accountJson(req, user)))
  },

  handleListRights: (req, res) => {
    assertCan(currentUser(req), 'manageAccounts')
    res.json(rightsByRole())
  },

  // The temporary password is returned once: HR passes it on to the user, no e-mail is sent.
  handleCreateAccount: async (req, res) => {
    const { user, temporaryPassword } = await service.createAccount(
      currentUser(req),
      getAccountRequest(req),
    )
    res.status(201).json({ ...accountJson(req, user), temporary_password: temporaryPassword })
  },

  handleResetPassword: async (req, res) => {
    const { user, temporaryPassword } = await service.resetPassword(currentUser(req), getId(req))
    res.json({ ...accountJson(req, user), temporary_password: temporaryPassword })
  },

  handleUpdateAccount: async (req, res) => {
    const user = await service.updateAccount(currentUser(req), getId(req), getAccountUpdate(req))
    res.json(accountJson(req, user))
  },
})
