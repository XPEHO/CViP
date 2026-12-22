/** Translation between HTTP requests/responses (snake_case, text) and the typed values of the services. */
import type { Request } from 'express'
import type { ListFilter } from '../repositories/referential.repository.ts'
import { toCamelCaseKeys, toSnakeCaseKeys } from '../utils/naming.ts'
import { validationError } from '../utils/api-error.ts'
import {
  parseBody,
  parseObject,
  parseQueryBoolean,
  parseQueryLimit,
  parseQueryOffset,
  parseQueryString,
  parseUuid,
  rejectUnknownKeys,
} from '../utils/validation.ts'
import type { FieldSpecs } from '../utils/validation.ts'

/** Identifier `:id` of the route. */
export const getId = (req: Request): string => parseUuid(req.params.id)

/** Client address of the request, as added by the trusted proxy (`trust proxy`); the password locks count by it. */
export const clientAddressOf = (req: Request): string =>
  req.ip ?? req.socket.remoteAddress ?? 'inconnue'

/** List filters: `q`, `active` and `include_merged`. */
export const getListQuery = (req: Request): ListFilter => ({
  q: parseQueryString(req.query.q, 'q')?.trim() || undefined,
  active: parseQueryBoolean(req.query.active, 'active'),
  includeMerged: parseQueryBoolean(req.query.include_merged, 'include_merged'),
})

/** Autocomplete parameters: input `q` and `limit` (10 by default, 50 at most). */
export const getSuggestQuery = (req: Request): { q: string; limit: number } => ({
  q: parseQueryString(req.query.q, 'q')?.trim() ?? '',
  limit: parseQueryLimit(req.query.limit, { fallback: 10, max: 50 }),
})

/** Most items in a page when the request does not say. */
export const DEFAULT_PAGE_SIZE = 50

/** Most items a page may hold. */
export const MAX_PAGE_SIZE = 200

/** Page asked of a list: `limit` and `offset`. */
export const getPageQuery = (req: Request): { limit: number; offset: number } => ({
  limit: parseQueryLimit(req.query.limit, { fallback: DEFAULT_PAGE_SIZE, max: MAX_PAGE_SIZE }),
  offset: parseQueryOffset(req.query.offset),
})

/** Create or update body, validated and converted to camelCase entity properties. */
export const getBody = (
  req: Request,
  fields: FieldSpecs,
  options: { partial?: boolean } = {},
): Record<string, unknown> => toCamelCaseKeys(parseBody(req.body, fields, options))

/** Merge target `target_id`; rejects an invalid body or a merge into itself. */
export const getMergeTarget = (req: Request, sourceId: string): string => {
  const body = parseObject(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['target_id'])
  const targetId = parseUuid(body.target_id, 'target_id')
  if (sourceId === targetId) {
    throw validationError('Un élément ne peut pas être fusionné avec lui-même')
  }
  return targetId
}

/** List `ids` of a reordering: non-empty, valid identifiers and no duplicates. */
export const getOrderIds = (req: Request): string[] => {
  const ids = (req.body as { ids?: unknown } | undefined)?.ids
  if (!Array.isArray(ids) || ids.length === 0)
    throw validationError('ids doit être une liste non vide')
  const parsed = ids.map((id) => parseUuid(id, 'ids'))
  if (new Set(parsed).size !== parsed.length) throw validationError('ids contient des doublons')
  return parsed
}

/** JSON representation of an entity: snake_case keys, as in the API contract. */
export const toResponse = (entity: object): Record<string, unknown> => toSnakeCaseKeys(entity)

/** Value of a request cookie; a malformed cookie counts as absent. */
export const readCookie = (req: Request, name: string): string | undefined => {
  for (const part of req.header('cookie')?.split(';') ?? []) {
    const separator = part.indexOf('=')
    if (separator === -1 || part.slice(0, separator).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(separator + 1).trim())
    } catch {
      return undefined
    }
  }
  return undefined
}
