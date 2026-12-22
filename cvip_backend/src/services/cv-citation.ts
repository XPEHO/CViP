/** How a client and its projects may be named on a CV, from the citation rule of the client. */
import type { CitationRule } from '../entities/Client.ts'

/** Citation rule of a client, with what it applies to. */
export interface ClientCitation {
  clientName: string
  citationRule: CitationRule
  anonymizedLabel: string | null
}

/** Name of the client allowed on a CV: its own, its anonymized label, or `null` when it must not be mentioned. */
export const citedClientName = (client: ClientCitation): string | null => {
  if (client.citationRule === 'citable') return client.clientName
  return client.citationRule === 'anonymized' ? client.anonymizedLabel : null
}

/** Label of a project on the CVs: the client as it may be cited, then the project. */
export const projectCvLabel = (project: ClientCitation & { name: string }): string =>
  [citedClientName(project), project.name].filter(Boolean).join(' — ')
