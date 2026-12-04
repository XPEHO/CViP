/** Certification referential calls: suggestions from the shared catalogue while typing a title. */
import { request } from '../core/http-client'

/** Certification of the catalogue, as suggested by the API (merged duplicates resolve to their canonical item). */
export interface CertificationSuggestion {
  id: string
  name: string
  organization: string | null
}

/** Active certifications whose name contains the query, those starting with it first. */
export const suggestCertifications = (q: string, limit = 8): Promise<CertificationSuggestion[]> =>
  request(`/certifications/suggest?q=${encodeURIComponent(q)}&limit=${limit}`)
