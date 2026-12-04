/** HTTP handlers of the shared CV page reached by a client through a personal link and its password. */
import type { Request, RequestHandler, Response } from 'express'
import { clientAddressOf, readCookie } from '../mappers/http.mapper.ts'
import type { RecipientAccess } from '../repositories/version.repository.ts'
import { ForbiddenError } from '../services/auth.errors.ts'
import type { CvService } from '../services/cv.service.ts'
import { sendCvHtml, sendCvPdf } from '../utils/cv-response.ts'

/** HTTP handlers of the shared page. */
export interface PublicShareController {
  handleShow: RequestHandler
  handleUnlock: RequestHandler
  handlePdf: RequestHandler
}

const TOKEN_RE = /^[\w-]{43}$/

/** Plain page of the shared space, for the cases where no CV is shown. */
const noticePage = (title: string, heading: string, text: string) =>
  '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  `<meta name="robots" content="noindex, nofollow"><title>${title}</title></head>` +
  '<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#1b1f24">' +
  `<main><h1>${heading}</h1><p>${text}</p></main></body></html>`

const UNAVAILABLE_PAGE = noticePage(
  'CV indisponible',
  'Ce CV n’est plus disponible',
  'Le lien a expiré ou a été révoqué. Si vous avez besoin de ce CV, contactez votre interlocuteur XPEHO.',
)

const TOO_MANY_REQUESTS_PAGE = noticePage(
  'Trop de demandes',
  'Trop de demandes',
  'Cette adresse a ouvert trop de pages en peu de temps. Réessayez dans quelques minutes.',
)

/** Answer of the shared space once a client address exceeds its rate limit: a page, not the API's JSON. */
export const sendTooManyRequestsPage = (_req: Request, res: Response): void => {
  sendCvHtml(res, TOO_MANY_REQUESTS_PAGE, 429)
}

/** Cookie remembering that this device entered the password of a recipient's link. */
const cookieName = (access: RecipientAccess) => `cvip_share_${access.recipient.id}`

/** Creates the HTTP handlers of the shared page. */
export const createPublicShareController = (service: CvService): PublicShareController => {
  /** Usable personal link of the request, or `null` after answering the "unavailable" page. */
  const open = async (req: Request, res: Response): Promise<RecipientAccess | null> => {
    const token = String(req.params.token)
    const access = TOKEN_RE.test(token) ? await service.openShare(token) : null
    if (!access) sendCvHtml(res, UNAVAILABLE_PAGE, 404)
    return access
  }
  /** Whether this device already entered the password of the link. */
  const unlocked = (req: Request, access: RecipientAccess) =>
    service.isUnlocked(access, readCookie(req, cookieName(access)))

  return {
    handleShow: async (req, res) => {
      const access = await open(req, res)
      if (!access) return
      if (!unlocked(req, access)) {
        sendCvHtml(res, await service.passwordPage(false))
        return
      }
      // Relative to /…/p/:token, so it works behind the proxy that strips /api.
      const downloadUrl = `${String(req.params.token)}/pdf`
      const userAgent = req.header('user-agent') ?? null
      sendCvHtml(res, await service.renderShared(access, { downloadUrl, userAgent }))
    },

    handleUnlock: async (req, res) => {
      const access = await open(req, res)
      if (!access) return
      const password = (req.body as { password?: unknown } | undefined)?.password
      const outcome =
        typeof password === 'string'
          ? await service.checkSharePassword(access, password, clientAddressOf(req))
          : ({ result: 'wrong' } as const)
      if (outcome.result !== 'ok') {
        sendCvHtml(res, await service.passwordPage(true), outcome.result === 'locked' ? 429 : 401)
        return
      }
      // The cookie lives exactly as long as the signed proof it holds. `req.secure` follows the scheme the
      // proxy received (X-Forwarded-Proto): the cookie is Secure whenever the client uses HTTPS.
      res.cookie(cookieName(access), outcome.device.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.secure,
        expires: outcome.device.expiresAt,
        path: '/',
      })
      // Post/redirect/get: reloading the page does not resend the password.
      // `./` keeps the address relative to this page, whatever the token holds: `//host` or `\\host`
      // could never lead to another site. The proxy prefix (/api) is kept the same way.
      // Sonar S5146 silenced: the token matched TOKEN_RE and an existing share in `open`, and stays relative.
      res.redirect(303, `./${encodeURIComponent(String(req.params.token))}`) // NOSONAR S5146
    },

    handlePdf: async (req, res) => {
      const access = await open(req, res)
      if (!access) return
      if (!unlocked(req, access)) {
        sendCvHtml(res, UNAVAILABLE_PAGE, 403)
        return
      }
      try {
        sendCvPdf(res, await service.sharedPdf(access, req.header('user-agent') ?? null), 'cv.pdf')
      } catch (err) {
        // The share does not allow downloading: the page, not the JSON error of the API.
        if (!(err instanceof ForbiddenError)) throw err
        sendCvHtml(res, UNAVAILABLE_PAGE, 403)
      }
    },
  }
}
