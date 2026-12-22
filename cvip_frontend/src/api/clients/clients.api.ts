/** Client calls: list, sheet, archiving, and the contacts of a client. */
import { withQuery } from '@/utils/query-string'
import { request } from '../core/http-client'

/** Whether the CVs may name a client: by its name, by an anonymized label, or not at all. */
export type CitationRule = 'citable' | 'anonymized' | 'not_citable'

/** Labels of the citation rules, in the order of the choice list. */
export const CITATION_RULE_LABELS: Record<CitationRule, string> = {
  citable: 'Nom citable',
  anonymized: 'Anonymisé',
  not_citable: 'Non citable',
}

/** Person to contact at a client. */
export interface ClientContact {
  id: string
  name: string
  job_title: string | null
  email: string | null
  phone: string | null
}

/** Client as a row of the list. */
export interface ClientSummary {
  id: string
  name: string
  sector_id: string | null
  sector_name: string | null
  city: string | null
  owner_id: string
  owner_name: string
  contact_count: number
  /** Date of the archiving; `null` while the client is active. */
  archived_at: string | null
}

/** Client sheet with its contacts. */
export interface Client {
  id: string
  name: string
  siret: string | null
  sector_id: string | null
  sector_name: string | null
  address: string | null
  postal_code: string | null
  city: string | null
  country: string | null
  email_domain: string | null
  citation_rule: CitationRule
  /** Label the CVs show instead of the name; set when the rule is `anonymized`. */
  anonymized_label: string | null
  owner_id: string
  owner_name: string
  archived_at: string | null
  created_at: string
  contacts: ClientContact[]
}

/** Account that can follow clients as business owner. */
export interface ClientOwner {
  id: string
  name: string
}

/** Values of a client sheet, as typed (empty optional fields are `null`). */
export interface ClientValues {
  name: string
  siret: string | null
  sector_id: string | null
  address: string | null
  postal_code: string | null
  city: string | null
  country: string | null
  email_domain: string | null
  citation_rule: CitationRule
  anonymized_label: string | null
  owner_id: string
}

/** Values of a contact. */
export interface ContactValues {
  name: string
  job_title: string | null
  email: string | null
  phone: string | null
}

/** Criteria of the client list. */
export interface ClientFilters {
  q?: string
  sector_id?: string
  /** Only the clients the signed-in user follows. */
  mine?: boolean
  include_archived?: boolean
  /** Clients to skip, to read the page after those already loaded. */
  offset?: number
  /** Clients per page, 200 at most. */
  limit?: number
}

/** One page of the client list, with the number of clients matching the filters. */
export interface ClientPage {
  items: ClientSummary[]
  total: number
}

/** A page of the clients matching the filters, by name; the archived ones only when asked for. */
export function listClients(filters: ClientFilters = {}): Promise<ClientPage> {
  return request(withQuery('/clients', filters))
}

/** Every active client by name, read page after page. */
export async function listAllClients(): Promise<ClientSummary[]> {
  const all: ClientSummary[] = []
  for (;;) {
    const page = await listClients({ limit: 200, offset: all.length })
    all.push(...page.items)
    // An empty page ends the reading even if clients were archived meanwhile.
    if (page.items.length === 0 || all.length >= page.total) return all
  }
}

/** Accounts that can be chosen as business owner. */
export const listClientOwners = (): Promise<ClientOwner[]> => request('/clients/owners')

/** Sheet of a client, archived or not. */
export const getClient = (id: string): Promise<Client> => request(`/clients/${id}`)

/** Creates a client. */
export const createClient = (values: ClientValues): Promise<Client> =>
  request('/clients', { method: 'POST', body: JSON.stringify(values) })

/** Changes some fields of a client sheet. */
export const updateClient = (id: string, values: Partial<ClientValues>): Promise<Client> =>
  request(`/clients/${id}`, { method: 'PATCH', body: JSON.stringify(values) })

/** Archives a client: it leaves the list and its sheet stops changing. */
export const archiveClient = (id: string): Promise<Client> =>
  request(`/clients/${id}/archive`, { method: 'POST' })

/** Restores an archived client. */
export const restoreClient = (id: string): Promise<Client> =>
  request(`/clients/${id}/restore`, { method: 'POST' })

/** Adds a contact to a client. */
export const addClientContact = (clientId: string, values: ContactValues): Promise<ClientContact> =>
  request(`/clients/${clientId}/contacts`, { method: 'POST', body: JSON.stringify(values) })

/** Changes some fields of a contact. */
export const updateClientContact = (
  clientId: string,
  contactId: string,
  values: Partial<ContactValues>,
): Promise<ClientContact> =>
  request(`/clients/${clientId}/contacts/${contactId}`, {
    method: 'PATCH',
    body: JSON.stringify(values),
  })

/** Deletes a contact. */
export const removeClientContact = (clientId: string, contactId: string): Promise<void> =>
  request(`/clients/${clientId}/contacts/${contactId}`, { method: 'DELETE' })
