/** Reading of the client bodies and queries, and JSON form of a client with its contacts. */
import type { Request } from 'express'
import type {
  ClientChange,
  ClientDetail,
  ClientInput,
  ContactChange,
  ContactInput,
} from '../repositories/client.repository.ts'
import type { ClientListRequest } from '../services/client.service.ts'
import { validationError } from '../utils/api-error.ts'
import {
  parseEmail,
  parsePhone,
  parseQueryBoolean,
  parseQueryLimit,
  parseQueryOffset,
  parseQueryString,
  parseUuid,
} from '../utils/validation.ts'
import type { FieldSpecs } from '../utils/validation.ts'
import { getBody, toResponse } from './http.mapper.ts'

/** Longest values accepted, mirrored by the `CHECK` constraints of the tables. */
export const CLIENT_LIMITS = { name: 200, address: 300, postalCode: 20, place: 100, person: 150 }

/** Domain name: dot-separated labels of letters, digits and inner hyphens (no backtracking). */
const DOMAIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)+$/

/** Longest domain name, in characters. */
const MAX_DOMAIN_LENGTH = 253

/** SIRET: 14 digits, typed with or without spaces; `null` when empty. */
const parseSiret = (value: unknown): string | null => {
  if (value === null || value === '') return null
  const siret = typeof value === 'string' ? value.replaceAll(/\s+/g, '') : ''
  if (!/^\d{14}$/.test(siret)) throw validationError('siret doit contenir 14 chiffres')
  return siret
}

/** Lowercase domain of the company e-mail addresses, typed with or without `@`; `null` when empty. */
const parseEmailDomain = (value: unknown): string | null => {
  if (value === null || value === '') return null
  const domain = typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : ''
  if (domain.length > MAX_DOMAIN_LENGTH || !DOMAIN_RE.test(domain)) {
    throw validationError('email_domain doit être un nom de domaine (exemple.fr)')
  }
  return domain
}

/** Optional identifier: `null` clears the reference. */
const parseOptionalUuid = (value: unknown, key: string): string | null =>
  value === null ? null : parseUuid(value, key)

/** Optional e-mail address: `null` or an empty text clears it. */
const parseOptionalEmail = (value: unknown, key: string): string | null =>
  value === null || value === '' ? null : parseEmail(value, key)

/** Fields of a client body. */
const CLIENT_FIELDS: FieldSpecs = {
  name: { type: 'name', required: true, max: CLIENT_LIMITS.name },
  siret: { type: 'custom', parse: parseSiret },
  sector_id: { type: 'custom', parse: parseOptionalUuid },
  address: { type: 'text', max: CLIENT_LIMITS.address },
  postal_code: { type: 'text', max: CLIENT_LIMITS.postalCode },
  city: { type: 'text', max: CLIENT_LIMITS.place },
  country: { type: 'text', max: CLIENT_LIMITS.place },
  email_domain: { type: 'custom', parse: parseEmailDomain },
  // A client always has an owner: `owner_id` cannot be cleared.
  owner_id: { type: 'custom', parse: parseUuid },
}

/** Fields of a contact body. */
const CONTACT_FIELDS: FieldSpecs = {
  name: { type: 'name', required: true, max: CLIENT_LIMITS.person },
  job_title: { type: 'text', max: CLIENT_LIMITS.person },
  email: { type: 'custom', parse: parseOptionalEmail },
  phone: { type: 'custom', parse: (value, key) => parsePhone(value, key) },
}

/** Body of a client creation: `name` is required, every other field is optional. */
export const getClientInput = (req: Request): ClientInput =>
  ({
    siret: null,
    sectorId: null,
    address: null,
    postalCode: null,
    city: null,
    country: null,
    emailDomain: null,
    ...getBody(req, CLIENT_FIELDS),
  }) as ClientInput

/** Body of a client update: the fields present, at least one. */
export const getClientChange = (req: Request): ClientChange =>
  getBody(req, CLIENT_FIELDS, { partial: true }) as ClientChange

/** Body of a contact creation: `name` is required. */
export const getContactInput = (req: Request): ContactInput =>
  ({
    jobTitle: null,
    email: null,
    phone: null,
    ...getBody(req, CONTACT_FIELDS),
  }) as ContactInput

/** Body of a contact update: the fields present, at least one. */
export const getContactChange = (req: Request): ContactChange =>
  getBody(req, CONTACT_FIELDS, { partial: true }) as ContactChange

/** Identifier `:contactId` of the route. */
export const getContactId = (req: Request): string => parseUuid(req.params.contactId, 'contactId')

/** Most clients in a page when the request does not say. */
export const DEFAULT_PAGE_SIZE = 50

/** Most clients a page may hold. */
export const MAX_PAGE_SIZE = 200

/** List criteria: `q`, `sector_id`, `mine`, `include_archived`, `limit` and `offset`. */
export const getClientFilter = (req: Request): ClientListRequest => {
  const sectorId = parseQueryString(req.query.sector_id, 'sector_id')
  return {
    q: parseQueryString(req.query.q, 'q')?.trim() || undefined,
    sectorId: sectorId === undefined ? undefined : parseUuid(sectorId, 'sector_id'),
    mine: parseQueryBoolean(req.query.mine, 'mine'),
    includeArchived: parseQueryBoolean(req.query.include_archived, 'include_archived'),
    limit: parseQueryLimit(req.query.limit, { fallback: DEFAULT_PAGE_SIZE, max: MAX_PAGE_SIZE }),
    offset: parseQueryOffset(req.query.offset),
  }
}

/** JSON of a client with its contacts. */
export const toClientResponse = (client: ClientDetail) => ({
  ...toResponse(client),
  contacts: client.contacts.map(toResponse),
})
