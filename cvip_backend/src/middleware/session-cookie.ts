/** Session cookie of the internal interface: the token never reaches the page's JavaScript. */
import type { Request, Response } from 'express'
import { readCookie } from '../mappers/http.mapper.ts'

/** Name of the cookie holding the session token. */
export const SESSION_COOKIE = 'cvip_session'

/** Session token sent by the browser, if any. */
export const readSessionCookie = (req: Request): string | undefined =>
  readCookie(req, SESSION_COOKIE)

/** Stores the session token in the browser, out of reach of scripts. */
export const setSessionCookie = (req: Request, res: Response, token: string): void => {
  // No expiry: the cookie ends with the browser, and the token keeps its own 8 h limit on the server.
  // Strict: no other site can make the browser send it. `req.secure` follows X-Forwarded-Proto.
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    path: '/',
  })
}

/** Removes the session token from the browser. */
export const clearSessionCookie = (req: Request, res: Response): void => {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    path: '/',
  })
}
