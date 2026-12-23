/** HTTP handlers of the pages reached by a client through a personal link: password, shared CV and access request. */
import type { Request, RequestHandler, Response } from 'express'
import { clientAddressOf, readCookie } from '../mappers/http.mapper.ts'
import { getRequesterForm } from '../mappers/share.mapper.ts'
import type { RecipientAccess } from '../repositories/share.repository.ts'
import { ForbiddenError } from '../services/auth.errors.ts'
import type { ShareService } from '../services/share.service.ts'
import { sendCvHtml, sendCvPdf } from '../utils/cv-response.ts'

/** HTTP handlers of the shared space. */
export interface PublicShareController {
  handleShow: RequestHandler
  handleUnlock: RequestHandler
  handlePdf: RequestHandler
  handleRequestForm: RequestHandler
  handleRequest: RequestHandler
  /** Answer once a client address exceeds its rate limit: a page, not the API's JSON. */
  handleTooManyRequests: RequestHandler
}

const TOKEN_RE = /^[\w-]{43}$/

/** Query marking the page shown once a request is sent. */
const SENT = 'sent'

/** Cookie remembering that this device entered the password of a recipient's link. */
const cookieName = (access: RecipientAccess) => `cvip_share_${access.recipient.id}`

/** Creates the HTTP handlers of the shared space. */
export const createPublicShareController = (service: ShareService): PublicShareController => {
  // Every address below is relative to the page that shows it, so it works behind the proxy that strips /api.
  /** Address of the access request form, from the page of the link. */
  const requestUrlOf = (token: string) => `${token}/access-request`

  /** Answers that the CV is no longer available, with the way to ask for an access when there is one. */
  const sendUnavailable = async (res: Response, status: number, requestUrl?: string) => {
    const page = await service.messagePage({
      title: 'Ce CV n’est plus disponible',
      text: 'Le lien a expiré ou a été révoqué. Si vous avez besoin de ce CV, demandez un nouvel accès à votre interlocuteur XPEHO.',
      ...(requestUrl ? { link: { label: 'Demander un accès', url: requestUrl } } : {}),
    })
    sendCvHtml(res, page, status)
  }

  /** Token of the request, or `null` when it cannot be one. */
  const tokenOf = (req: Request): string | null => {
    const token = String(req.params.token)
    return TOKEN_RE.test(token) ? token : null
  }

  /** Personal link of the request, or `null` after answering the "unavailable" page; an expired one only passes when asked for. */
  const open = async (
    req: Request,
    res: Response,
    { evenExpired = false } = {},
  ): Promise<RecipientAccess | null> => {
    const token = tokenOf(req)
    const link = token && (await service.open(token))
    if (link && (evenExpired || !link.expired)) return link.access
    await sendUnavailable(res, 404)
    return null
  }

  /** Whether this device already entered the password of the link. */
  const unlocked = (req: Request, access: RecipientAccess) =>
    service.isUnlocked(access, readCookie(req, cookieName(access)))

  return {
    handleShow: async (req, res) => {
      const token = tokenOf(req)
      const link = token && (await service.open(token))
      if (!token || !link || link.expired) {
        await sendUnavailable(res, 404, token && link ? requestUrlOf(token) : undefined)
        return
      }
      const { access } = link
      const requestUrl = requestUrlOf(token)
      if (!unlocked(req, access)) {
        const page = await service.passwordPage(access, { wrongPassword: false, requestUrl })
        sendCvHtml(res, page)
        return
      }
      const downloadUrl = `${token}/pdf`
      const userAgent = req.header('user-agent') ?? null
      sendCvHtml(res, await service.renderPage(access, { downloadUrl, requestUrl, userAgent }))
    },

    handleUnlock: async (req, res) => {
      const access = await open(req, res)
      if (!access) return
      const token = String(req.params.token)
      const password = (req.body as { password?: unknown } | undefined)?.password
      const outcome =
        typeof password === 'string'
          ? await service.checkPassword(access, password, clientAddressOf(req))
          : ({ result: 'wrong' } as const)
      if (outcome.result !== 'ok') {
        const options = { wrongPassword: true, requestUrl: requestUrlOf(token) }
        const page = await service.passwordPage(access, options)
        sendCvHtml(res, page, outcome.result === 'locked' ? 429 : 401)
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
      res.redirect(303, `./${encodeURIComponent(token)}`) // NOSONAR S5146
    },

    handlePdf: async (req, res) => {
      const access = await open(req, res)
      if (!access) return
      if (!unlocked(req, access)) {
        await sendUnavailable(res, 403)
        return
      }
      try {
        sendCvPdf(res, await service.renderPdf(access, req.header('user-agent') ?? null), 'cv.pdf')
      } catch (err) {
        // The share does not allow downloading: the page, not the JSON error of the API.
        if (!(err instanceof ForbiddenError)) throw err
        await sendUnavailable(res, 403)
      }
    },

    handleRequestForm: async (req, res) => {
      const access = await open(req, res, { evenExpired: true })
      if (!access) return
      const page =
        req.query[SENT] === undefined
          ? await service.requestPage({ values: {}, errors: {} })
          : await service.messagePage({
              title: 'Demande envoyée',
              text: 'Votre interlocuteur XPEHO l’examine. S’il l’accepte, il vous transmet un lien personnel et un mot de passe.',
              link: { label: 'Revenir au CV', url: `../${String(req.params.token)}` },
            })
      sendCvHtml(res, page)
    },

    handleRequest: async (req, res) => {
      const access = await open(req, res, { evenExpired: true })
      if (!access) return
      const form = getRequesterForm(req)
      if (!('requester' in form)) {
        sendCvHtml(res, await service.requestPage(form), 400)
        return
      }
      if (await service.requestAccess(access, form.requester)) {
        res.redirect(303, `./access-request?${SENT}`)
        return
      }
      const page = await service.messagePage({
        title: 'Demande non envoyée',
        text: 'Trop de demandes attendent déjà une réponse pour ce CV. Contactez votre interlocuteur XPEHO.',
      })
      sendCvHtml(res, page, 429)
    },

    handleTooManyRequests: async (_req, res) => {
      const page = await service.messagePage({
        title: 'Trop de demandes',
        text: 'Cette adresse a ouvert trop de pages en peu de temps. Réessayez dans quelques minutes.',
      })
      sendCvHtml(res, page, 429)
    },
  }
}
