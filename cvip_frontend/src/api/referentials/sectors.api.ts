/** Business sector referential calls: administration of the sectors. */
import { request } from '../core/http-client'
import { referentialApi } from './referential.api'

/** Business sector of the referential; a merged duplicate points to its canonical sector. */
export interface Sector {
  id: string
  name_fr: string
  name_en: string | null
  active: boolean
  merged_into_id: string | null
  /** Active consultants who have it on their master CV. */
  consultant_count: number
}

/** Editable values of a sector. */
export interface SectorValues {
  name_fr: string
  name_en: string | null
}

/** Administration of the sectors referential. */
export const sectorsAdmin = referentialApi<Sector, SectorValues>('/sectors', { mergeable: true })

/** Sectors a client can be given: the enabled ones, merged duplicates left out. */
export const listActiveSectors = (): Promise<Sector[]> => request('/sectors?active=true')
