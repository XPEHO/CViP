/** Validation of the requests on the shares, and JSON form of the shares, their recipients and the access requests. */
import type { Request } from 'express'
import type {
  AccessRequester,
  ListedShare,
  LockedLink,
  PendingAccessRequest,
  ShareFilter,
  ShareWithRecipients,
  SharedVersion,
} from '../repositories/share.repository.ts'
import { hasEnded, MAX_SHARE_DAYS, MAX_SHARE_RECIPIENTS } from '../services/share.service.ts'
import type { IssuedShare, RecipientInput } from '../services/share.service.ts'
import { ApiError, validationError } from '../utils/api-error.ts'
import {
  parseEmail,
  parseInteger,
  parseName,
  parseObject,
  parseQueryBoolean,
  parseQueryString,
  parseQueryUuid,
  rejectUnknownKeys,
} from '../utils/validation.ts'
import { getPageQuery } from './http.mapper.ts'

/** Longest name or company of a person asking for an access. */
export const MAX_REQUESTER_TEXT = 120

/** Recipients of a body, at least one and at most `MAX_SHARE_RECIPIENTS`. */
const parseRecipients = (value: unknown): RecipientInput[] => {
  if (!Array.isArray(value)) throw validationError('recipients doit être une liste')
  if (value.length === 0) throw validationError('Au moins un destinataire est requis')
  if (value.length > MAX_SHARE_RECIPIENTS) {
    throw validationError(`Au plus ${MAX_SHARE_RECIPIENTS} destinataires par partage`)
  }
  return value.map((item: unknown, i) => {
    const recipient = parseObject(item, `recipients[${i}]`)
    return {
      name: parseName(recipient.name, `recipients[${i}].name`),
      email: parseEmail(recipient.email, `recipients[${i}].email`),
    }
  })
}

/** Validity in days of a body, `null` when not given. */
const parseDays = (value: unknown): number | null =>
  value === undefined || value === null
    ? null
    : parseInteger(value, 'expires_in_days', 1, MAX_SHARE_DAYS)

/** Share creation: recipients, validity in days (30 by default) and PDF download. */
export const getShareRequest = (
  req: Request,
): { recipients: RecipientInput[]; expiresInDays: number; allowDownload: boolean } => {
  const body = parseObject(req.body ?? {}, 'body')
  return {
    recipients: parseRecipients(body.recipients),
    expiresInDays: parseDays(body.expires_in_days) ?? 30,
    allowDownload: body.allow_download === true,
  }
}

/** Recipients to add to a share. */
export const getNewRecipients = (req: Request): RecipientInput[] => {
  const body = parseObject(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['recipients'])
  return parseRecipients(body.recipients)
}

/** New end of a share. */
export const getShareExpiry = (req: Request): Date => {
  const body = parseObject(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['expires_at'])
  const date = new Date(typeof body.expires_at === 'string' ? body.expires_at : Number.NaN)
  if (Number.isNaN(date.getTime())) throw validationError('expires_at doit être une date ISO 8601')
  return date
}

/** List criteria: `q`, `consultant_id`, `include_ended`, `limit` and `offset`. */
export const getShareFilter = (req: Request): ShareFilter => ({
  q: parseQueryString(req.query.q, 'q')?.trim() || undefined,
  consultantId: parseQueryUuid(req.query.consultant_id, 'consultant_id'),
  clientId: parseQueryUuid(req.query.client_id, 'client_id'),
  includeEnded: parseQueryBoolean(req.query.include_ended, 'include_ended'),
  ...getPageQuery(req),
})

/** Validity of the share given to the author of a request, `null` for the date of the share they asked from. */
export const getAcceptance = (req: Request): number | null => {
  const body = parseObject(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['expires_in_days'])
  return parseDays(body.expires_in_days)
}

/** Outcome of the access request form: the person, or what was typed and the message of each refused field. */
export type RequesterForm =
  | { requester: AccessRequester }
  | {
      values: Partial<AccessRequester>
      errors: Partial<Record<keyof AccessRequester, string>>
    }

/** Parsers and messages of the fields of the access request form. */
const REQUESTER_FIELDS: Record<
  keyof AccessRequester,
  { parse: (value: unknown) => string; message: string }
> = {
  name: {
    parse: (value) => parseName(value, 'name', MAX_REQUESTER_TEXT),
    message: 'Indiquez votre prénom et votre nom.',
  },
  email: { parse: (value) => parseEmail(value), message: 'Indiquez un e-mail valide.' },
  company: {
    parse: (value) => parseName(value, 'company', MAX_REQUESTER_TEXT),
    message: 'Indiquez votre société.',
  },
}

/** Person asking for an access, read from the form of the shared space. */
export const getRequesterForm = (req: Request): RequesterForm => {
  const body = (req.body ?? {}) as Record<string, unknown>
  const values: Partial<AccessRequester> = {}
  const errors: Partial<Record<keyof AccessRequester, string>> = {}
  for (const key of ['name', 'email', 'company'] as const) {
    const typed = body[key]
    values[key] = typeof typed === 'string' ? typed : ''
    try {
      values[key] = REQUESTER_FIELDS[key].parse(typed)
    } catch (err) {
      if (!(err instanceof ApiError)) throw err
      errors[key] = REQUESTER_FIELDS[key].message
    }
  }
  const { name = '', email = '', company = '' } = values
  return Object.keys(errors).length > 0
    ? { values, errors }
    : { requester: { name, email, company } }
}

/** JSON of the links just created; each token and password appear only in this response. */
export const toIssuedShareResponse = (share: IssuedShare) => ({
  expires_at: share.expiresAt,
  allow_download: share.allowDownload,
  recipients: share.recipients.map(({ recipient, token, password }) => ({
    id: recipient.id,
    name: recipient.name,
    email: recipient.email,
    path: `/p/${token}`,
    password,
  })),
})

/** JSON of a share, its recipients and their views. */
export const toShareResponse = (share: ShareWithRecipients) => ({
  id: share.id,
  expires_at: share.expiresAt,
  allow_download: share.allowDownload,
  revoked_at: share.revokedAt,
  created_at: share.createdAt,
  recipients: share.recipients.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    revoked_at: r.revokedAt,
    views: r.views,
    downloads: r.downloads,
    last_viewed_at: r.lastViewedAt,
  })),
})

/** JSON of the version a share or a request is about, with its consultant. */
const toSharedVersionResponse = ({ version, consultant }: SharedVersion) => ({
  version,
  consultant: {
    id: consultant.id,
    first_name: consultant.firstName,
    last_name: consultant.lastName,
  },
})

/** JSON of a share as listed outside its version. */
export const toListedShareResponse = (share: ListedShare) => ({
  ...toShareResponse(share),
  ...toSharedVersionResponse(share),
  client: share.client,
})

/** JSON of a link locked by wrong passwords: who it was made for, never its address or secret. */
export const toLockedLinkResponse = (link: LockedLink) => ({
  recipient_id: link.recipientId,
  recipient_name: link.recipientName,
  client: link.client,
  locked_at: link.lockedAt,
  ...toSharedVersionResponse(link),
})

/** JSON of an access request waiting for a decision. */
export const toAccessRequestResponse = (request: PendingAccessRequest) => ({
  id: request.id,
  name: request.name,
  email: request.email,
  company: request.company,
  created_at: request.createdAt,
  asked_from: request.askedFrom,
  shared_by: request.sharedBy,
  share: {
    id: request.share.id,
    expires_at: request.share.expiresAt,
    ended: hasEnded(request.share, new Date()),
  },
  ...toSharedVersionResponse(request),
})
