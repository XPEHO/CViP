/** Refuses the state-changing requests that another site makes a browser send (CSRF). */
import type { RequestHandler } from 'express'
import { CrossSiteRequestError } from '../services/auth.errors.ts'

/** Methods that only read, which a cross-site request may send. */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** `Sec-Fetch-Site` values of a request made by the application itself, or typed by the user. */
const OWN_SITE = new Set(['same-origin', 'none'])

/**
 * Second barrier after the `SameSite=Strict` session cookie. Browsers send `Sec-Fetch-Site`; a client
 * that does not (API tests, curl) carries no browser cookie another site could abuse, so it passes.
 */
export const rejectCrossSiteWrites: RequestHandler = (req, _res, next) => {
  const site = req.header('sec-fetch-site')
  if (!SAFE_METHODS.has(req.method) && site !== undefined && !OWN_SITE.has(site)) {
    throw new CrossSiteRequestError()
  }
  next()
}
