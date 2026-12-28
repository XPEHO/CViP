/** Business rules of the clients and of their contacts: rights, owner, sector, archiving. */
import type {
  ClientChange,
  ClientContact,
  ClientDetail,
  ClientFilter,
  ClientGuard,
  ClientInput,
  ClientName,
  ClientPage,
  ClientRepository,
  ContactChange,
  ContactInput,
  LockedClient,
  ReferenceLookup,
} from '../repositories/client.repository.ts'
import type { AccountOption, UserRepository } from '../repositories/user.repository.ts'
import { assertCan } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import {
  ClientArchivedError,
  ClientContactNotFoundError,
  ClientInvalidReferenceError,
  ClientLabelRequiredError,
  ClientNotFoundError,
} from './client.errors.ts'
import { PERMISSIONS } from './permissions.ts'

/** Criteria of the client list as asked: `mine` keeps the clients the user follows. */
export interface ClientListRequest {
  q?: string
  sectorId?: string
  mine?: boolean
  includeArchived?: boolean
  offset: number
  limit: number
}

/** Client use cases; every one needs the `manageClients` capability, but for the names. */
export interface ClientService {
  list: (actor: AuthUser, request: ClientListRequest) => Promise<ClientPage>
  /** Names of the active clients, for a consultant who adds a mission too. */
  listNames: (actor: AuthUser) => Promise<ClientName[]>
  get: (actor: AuthUser, id: string) => Promise<ClientDetail>
  /** Creates a client, followed by the actor unless another owner is given. */
  create: (actor: AuthUser, input: ClientInput) => Promise<ClientDetail>
  update: (actor: AuthUser, id: string, change: ClientChange) => Promise<ClientDetail>
  archive: (actor: AuthUser, id: string) => Promise<ClientDetail>
  restore: (actor: AuthUser, id: string) => Promise<ClientDetail>
  /** Accounts that can follow a client. */
  listOwners: (actor: AuthUser) => Promise<AccountOption[]>
  addContact: (actor: AuthUser, clientId: string, input: ContactInput) => Promise<ClientContact>
  updateContact: (
    actor: AuthUser,
    clientId: string,
    contactId: string,
    change: ContactChange,
  ) => Promise<ClientContact>
  removeContact: (actor: AuthUser, clientId: string, contactId: string) => Promise<void>
}

/** Refuses the write on an archived client; replayed by the repository under the lock of the client. */
const refuseArchived = (client: Pick<LockedClient, 'archivedAt'>): void => {
  if (client.archivedAt) throw new ClientArchivedError()
}

/** Refuses an anonymized client without the label that replaces its name. */
const checkCitation = ({
  citationRule,
  anonymizedLabel,
}: Pick<ClientInput, 'citationRule' | 'anonymizedLabel'>): void => {
  if (citationRule === 'anonymized' && !anonymizedLabel) throw new ClientLabelRequiredError()
}

/** Creates the client service on its repository and on the accounts it offers as owners. */
export const createClientService = (
  repository: ClientRepository,
  accounts: Pick<UserRepository, 'listActiveWithRoles'>,
): ClientService => {
  /** Roles that may follow a client. */
  const ownerRoles = [...PERMISSIONS.manageClients]

  /** Refuses an owner or a sector that cannot be used, so the write never stores a dead reference. */
  const checkReferences = async (lookup: ReferenceLookup, values: ClientChange): Promise<void> => {
    if (values.ownerId !== undefined && !(await lookup.isOwnerUsable(values.ownerId, ownerRoles))) {
      throw new ClientInvalidReferenceError('owner_id')
    }
    if (values.sectorId && !(await lookup.isSectorUsable(values.sectorId))) {
      throw new ClientInvalidReferenceError('sector_id')
    }
  }

  /** Client as stored, or `ClientNotFoundError`. */
  const load = async (id: string): Promise<ClientDetail> => {
    const client = await repository.findById(id)
    if (!client) throw new ClientNotFoundError()
    return client
  }

  /** Error of a contact write that found nothing: the client is missing, or only the contact is. */
  const missingContact = async (clientId: string): Promise<never> => {
    await load(clientId)
    throw new ClientContactNotFoundError()
  }

  /** Archives or restores the client and returns it as stored. */
  const setArchived = async (actor: AuthUser, id: string, archived: boolean) => {
    assertCan(actor, 'manageClients')
    if (!(await repository.setArchived(id, archived))) throw new ClientNotFoundError()
    return load(id)
  }

  return {
    list: async (actor, { q, sectorId, mine, includeArchived, offset, limit }) => {
      assertCan(actor, 'manageClients')
      const filter: ClientFilter = { offset, limit }
      if (q) filter.q = q
      if (sectorId) filter.sectorId = sectorId
      if (mine) filter.ownerId = actor.id
      if (includeArchived) filter.includeArchived = true
      return repository.list(filter)
    },

    listNames: async (actor) => {
      if (!actor.consultantId) assertCan(actor, 'manageClients')
      return repository.listNames()
    },

    get: async (actor, id) => {
      assertCan(actor, 'manageClients')
      return load(id)
    },

    create: async (actor, input) => {
      assertCan(actor, 'manageClients')
      checkCitation(input)
      const id = await repository.create(
        { ...input, ownerId: input.ownerId ?? actor.id },
        (lookup) => checkReferences(lookup, input),
      )
      return load(id)
    },

    update: async (actor, id, change) => {
      assertCan(actor, 'manageClients')
      /** Refuses an archived client, and a sector or an owner that changes to one that cannot be used. */
      const guard: ClientGuard = async (client, lookup) => {
        refuseArchived(client)
        checkCitation({ ...client, ...change })
        // The form sends the whole sheet: a sector or an owner that is no longer usable but is kept as it is must not block the edit.
        await checkReferences(lookup, {
          ...(change.ownerId !== undefined && change.ownerId !== client.ownerId
            ? { ownerId: change.ownerId }
            : {}),
          ...(change.sectorId !== undefined && change.sectorId !== client.sectorId
            ? { sectorId: change.sectorId }
            : {}),
        })
      }
      if (!(await repository.update(id, change, guard))) throw new ClientNotFoundError()
      return load(id)
    },

    archive: (actor, id) => setArchived(actor, id, true),

    restore: (actor, id) => setArchived(actor, id, false),

    listOwners: async (actor) => {
      assertCan(actor, 'manageClients')
      return accounts.listActiveWithRoles(ownerRoles)
    },

    addContact: async (actor, clientId, input) => {
      assertCan(actor, 'manageClients')
      const contact = await repository.addContact(clientId, input, refuseArchived)
      if (!contact) throw new ClientNotFoundError()
      return contact
    },

    updateContact: async (actor, clientId, contactId, change) => {
      assertCan(actor, 'manageClients')
      const contact = await repository.updateContact(clientId, contactId, change, refuseArchived)
      return contact ?? missingContact(clientId)
    },

    removeContact: async (actor, clientId, contactId) => {
      assertCan(actor, 'manageClients')
      if (!(await repository.removeContact(clientId, contactId, refuseArchived))) {
        await missingContact(clientId)
      }
    },
  }
}
