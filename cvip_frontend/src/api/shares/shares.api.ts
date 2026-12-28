/** Shares of the versions with clients: the personal links, their recipients, and the requests of the people who ask for one. */
import { withQuery } from '@/utils/query-string'
import { readAllPages } from '../core/pages'
import type { Page } from '../core/pages'
import { BASE_URL, request } from '../core/http-client'
import type { VersionSummary } from '../cv/cv.api'

/** Recipient of a share, with its views. */
export interface ShareRecipient {
  id: string
  name: string
  email: string
  revoked_at: string | null
  views: number
  downloads: number
  last_viewed_at: string | null
}

/** Share of a version. */
export interface Share {
  id: string
  expires_at: string
  allow_download: boolean
  revoked_at: string | null
  created_at: string
  recipients: ShareRecipient[]
}

/** Personal link just created: path and password shown once. */
export interface IssuedLink {
  id: string
  name: string
  email: string
  path: string
  password: string
}

/** Version a share or a request is about, with its consultant. */
export interface SharedVersion {
  version: Pick<VersionSummary, 'id' | 'name' | 'status'>
  consultant: { id: string; first_name: string; last_name: string }
}

/** Share listed outside its version. */
export interface ListedShare extends Share, SharedVersion {
  client: VersionSummary['client']
}

/** Request of a person who opened the link of someone else, waiting for a decision. */
export interface AccessRequest extends SharedVersion {
  id: string
  name: string
  email: string
  company: string
  created_at: string
  /** Recipient whose link they came from. */
  asked_from: string
  /** Account that shared the version, `null` once deleted. */
  shared_by: string | null
  share: { id: string; expires_at: string; ended: boolean }
}

/** Personal link locked by wrong passwords in the last day. */
export interface LockedLink extends SharedVersion {
  recipient_id: string
  recipient_name: string
  /** Client of the version, `null` for none. */
  client: VersionSummary['client']
  locked_at: string
}

/** Links locked recently, the latest first. */
export const listLockedLinks = (): Promise<LockedLink[]> => request('/shares/locked')

/** Filters of the list of shares; without `include_ended`, only those still open. */
export interface ShareFilters {
  q?: string
  consultant_id?: string
  client_id?: string
  include_ended?: boolean
}

/** Shares of a version. */
export const listShares = (versionId: string): Promise<Share[]> =>
  request(`/versions/${versionId}/shares`)

/** Links just created on a share. */
export interface IssuedShare {
  expires_at: string
  recipients: IssuedLink[]
}

/** Values of a new share. */
export interface NewShare {
  recipients: { name: string; email: string }[]
  expires_in_days: number
  allow_download: boolean
}

/** Shares a version with named recipients. */
export const createShare = (versionId: string, values: NewShare): Promise<IssuedShare> =>
  request(`/versions/${versionId}/shares`, { method: 'POST', body: JSON.stringify(values) })

/** Revokes a whole share. */
export const revokeShare = (id: string): Promise<void> =>
  request(`/shares/${id}/revoke`, { method: 'POST' })

/** Revokes the link of one recipient. */
export const revokeRecipient = (id: string): Promise<void> =>
  request(`/share-recipients/${id}/revoke`, { method: 'POST' })

/** Public address of a personal link (served by the API, outside the internal interface). */
export const publicLinkUrl = (path: string): string =>
  `${globalThis.location.origin}${BASE_URL}${path}`

/** Page of the shares of every version, the latest first. */
export const searchShares = (
  filters: ShareFilters & { limit?: number; offset?: number } = {},
): Promise<Page<ListedShare>> => request(withQuery('/shares', { ...filters }))

/** Every share matching the filters, read page after page. */
export const listAllShares = (filters: ShareFilters): Promise<ListedShare[]> =>
  readAllPages((page) => searchShares({ ...filters, ...page }))

/** Moves the end of a share; its links and passwords stay the same. */
export const updateShareExpiry = (id: string, expiresAt: string): Promise<Share> =>
  request(`/shares/${id}`, { method: 'PATCH', body: JSON.stringify({ expires_at: expiresAt }) })

/** Adds recipients to a share, until the same date as the others. */
export const addShareRecipients = (
  id: string,
  recipients: NewShare['recipients'],
): Promise<IssuedShare> =>
  request(`/shares/${id}/recipients`, { method: 'POST', body: JSON.stringify({ recipients }) })

/** Requests waiting for a decision, the oldest first. */
export const listAccessRequests = (): Promise<AccessRequest[]> => request('/access-requests')

/** Gives an access to the author of a request: for these days, or until the date of the share when `null`. */
export const acceptAccessRequest = (id: string, days: number | null): Promise<IssuedShare> =>
  request(`/access-requests/${id}/accept`, {
    method: 'POST',
    body: JSON.stringify(days === null ? {} : { expires_in_days: days }),
  })

/** Refuses a request; who asked is forgotten. */
export const refuseAccessRequest = (id: string): Promise<void> =>
  request(`/access-requests/${id}/refuse`, { method: 'POST' })
