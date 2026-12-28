/** API call error and stable error codes, mirroring the backend `ErrorCode` type. */

type ReferentialDomain = 'SKILL' | 'SKILL_CATEGORY' | 'SKILL_LEVEL' | 'SECTOR' | 'CERTIFICATION'
type MergeableDomain = Exclude<ReferentialDomain, 'SKILL_LEVEL'>

/** Error codes known to the application (backend plus codes produced by the client). */
export type ApiErrorCode =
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
  | 'CLIENT_NOT_FOUND'
  | 'CLIENT_CONTACT_NOT_FOUND'
  | 'CLIENT_DUPLICATE'
  | 'CLIENT_ARCHIVED'
  | 'CLIENT_INVALID_REFERENCE'
  | 'PROJECT_NOT_FOUND'
  | 'PROJECT_DUPLICATE'
  | 'PROJECT_NOT_EMPTY'
  | 'PROJECT_INVALID_REFERENCE'
  | 'MISSION_NOT_FOUND'
  | 'MISSION_DUPLICATE'
  | 'MISSION_INVALID_REFERENCE'
  // Code produced by the client itself: the server did not respond.
  | 'NETWORK_ERROR'

/** API call error: stable code, HTTP status (0 without a response) and message. */
export class ApiError extends Error {
  code: ApiErrorCode
  status: number
  details?: unknown

  constructor(code: ApiErrorCode, status: number, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}
