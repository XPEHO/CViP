/** Certification referential calls: suggestions from the shared catalogue while typing a title, and administration of the catalogue. */
import { request } from '../core/http-client'
import { referentialApi } from './referential.api'

/** Certification of the catalogue, as suggested by the API (merged duplicates resolve to their canonical item). */
export interface CertificationSuggestion {
  id: string
  name: string
  organization: string | null
}

/** Certification of the catalogue; a merged duplicate points to its canonical certification. */
export interface Certification extends CertificationSuggestion {
  active: boolean
  merged_into_id: string | null
  /** Active consultants who have it on their master CV. */
  consultant_count: number
}

/** Editable values of a certification. */
export interface CertificationValues {
  name: string
  organization: string | null
}

/** Active certifications whose name contains the query, those starting with it first. */
export const suggestCertifications = (q: string, limit = 8): Promise<CertificationSuggestion[]> =>
  request(`/certifications/suggest?q=${encodeURIComponent(q)}&limit=${limit}`)

/** Administration of the certification catalogue. */
export const certificationsAdmin = referentialApi<Certification, CertificationValues>(
  '/certifications',
  { mergeable: true },
)
