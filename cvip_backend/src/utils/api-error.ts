/** API errors: stable codes, associated HTTP status and `{ code, message, details? }` response body. */
import type { Response } from 'express'

/** Referentials exposed by the API; each one prefixes the error codes of its domain. */
export type ReferentialDomain =
  'SKILL' | 'SKILL_CATEGORY' | 'SKILL_LEVEL' | 'SECTOR' | 'CERTIFICATION'

/** Referentials whose duplicates can be merged. */
export type MergeableDomain = Exclude<ReferentialDomain, 'SKILL_LEVEL'>

/** Stable API error codes; the frontend relies on them, never on the message text. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'BAD_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'NOT_FOUND'
  | 'REFERENCED_OR_MISSING'
  | 'INTERNAL_ERROR'
  | `${ReferentialDomain}_NOT_FOUND`
  | `${ReferentialDomain}_DUPLICATE`
  | `${MergeableDomain}_MERGED`
  | `${MergeableDomain}_ALREADY_MERGED`
  | `${MergeableDomain}_TARGET_MERGED`
  | `${MergeableDomain}_TARGET_INACTIVE`
  | 'SKILL_DISABLED'
  | 'SKILL_CATEGORY_NOT_EMPTY'
  | AuthErrorCode
  | 'USER_NOT_FOUND'
  | 'USER_DUPLICATE'
  | 'CONSULTANT_NOT_FOUND'
  | 'CV_SECTOR_UNKNOWN'
  | 'CV_CONFLICT'
  | 'VERSION_NOT_FOUND'
  | 'VERSION_LOCKED'
  | 'VERSION_INVALID_REFERENCE'
  | 'VERSION_NOT_ARCHIVED'
  | 'VERSION_GAP_CHANGED'
  | 'CONSULTANT_INACTIVE'
  | 'SHARE_NOT_FOUND'
  | 'SHARE_RECIPIENT_NOT_FOUND'
  | 'SHARE_ENDED'
  | 'SHARE_FULL'
  | 'ACCESS_REQUEST_NOT_FOUND'
  | ClientErrorCode
  | ProjectErrorCode

/** Error codes of the clients and of their contacts. */
export type ClientErrorCode =
  | 'CLIENT_NOT_FOUND'
  | 'CLIENT_CONTACT_NOT_FOUND'
  | 'CLIENT_DUPLICATE'
  | 'CLIENT_ARCHIVED'
  | 'CLIENT_INVALID_REFERENCE'

/** Error codes of the projects and of the missions. */
export type ProjectErrorCode =
  | 'PROJECT_NOT_FOUND'
  | 'PROJECT_DUPLICATE'
  | 'PROJECT_NOT_EMPTY'
  | 'PROJECT_INVALID_REFERENCE'
  | 'MISSION_NOT_FOUND'
  | 'MISSION_DUPLICATE'
  | 'MISSION_INVALID_REFERENCE'

/** Authentication and access-control error codes. */
export type AuthErrorCode =
  | 'AUTH_REQUIRED'
  | 'INVALID_TOKEN'
  | 'FORBIDDEN'
  | 'CROSS_SITE_REQUEST'
  | 'INVALID_CREDENTIALS'
  | 'TEMPORARY_PASSWORD_EXPIRED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'INVALID_CURRENT_PASSWORD'
  | 'WEAK_PASSWORD'
  | 'TOO_MANY_REQUESTS'

/** JSON body returned for any error. */
export interface ErrorBody {
  code: ErrorCode
  message: string
  details?: unknown
}

const FIXED_STATUS: Partial<Record<ErrorCode, number>> = {
  VALIDATION_ERROR: 400,
  BAD_REQUEST: 400,
  PAYLOAD_TOO_LARGE: 413,
  NOT_FOUND: 404,
  INTERNAL_ERROR: 500,
  AUTH_REQUIRED: 401,
  INVALID_TOKEN: 401,
  INVALID_CREDENTIALS: 401,
  TEMPORARY_PASSWORD_EXPIRED: 401,
  INVALID_CURRENT_PASSWORD: 401,
  FORBIDDEN: 403,
  CROSS_SITE_REQUEST: 403,
  PASSWORD_CHANGE_REQUIRED: 403,
  WEAK_PASSWORD: 400,
  CV_SECTOR_UNKNOWN: 400,
  VERSION_INVALID_REFERENCE: 400,
  CLIENT_INVALID_REFERENCE: 400,
  PROJECT_INVALID_REFERENCE: 400,
  MISSION_INVALID_REFERENCE: 400,
  TOO_MANY_REQUESTS: 429,
}

/** HTTP status of a code: `*_NOT_FOUND` is 404, business conflicts are 409. */
export const statusOf = (code: ErrorCode): number =>
  FIXED_STATUS[code] ?? (code.endsWith('_NOT_FOUND') ? 404 : 409)

/** Error thrown by the HTTP layer (mappers, validation) and translated by the error handler. */
export class ApiError extends Error {
  readonly code: ErrorCode
  readonly details: unknown

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
  }
}

/** 400 validation error of an input (body, parameter or query). */
export const validationError = (message: string, details?: unknown): ApiError =>
  new ApiError('VALIDATION_ERROR', message, details)

/** Sends the error body with the status associated with the code. */
export const sendError = (
  res: Response,
  code: ErrorCode,
  message: string,
  details?: unknown,
): void => {
  const body: ErrorBody = { code, message }
  if (details !== undefined) body.details = details
  res.status(statusOf(code)).json(body)
}
