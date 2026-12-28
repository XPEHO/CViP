/** Client repository: clients, their contacts, and the locked reads that keep a write consistent. */
import { IsNull, Not } from 'typeorm'
import type { DataSource, EntityManager, SelectQueryBuilder } from 'typeorm'
import { Client, ClientContact as ClientContactRow } from '../entities/Client.ts'
import type { CitationRule } from '../entities/Client.ts'
import { Project } from '../entities/Project.ts'
import { Sector } from '../entities/Sector.ts'
import { User } from '../entities/User.ts'
import type { UserRole } from '../entities/roles.ts'
import { citedClientName } from '../services/cv-citation.ts'
import { ClientDuplicateError } from '../services/client.errors.ts'
import { isUniqueViolation, pgConstraint } from '../utils/pg-error.ts'
import { escapeLike } from '../utils/validation.ts'
import { accountLabel, lockActiveWithRole } from './user.repository.ts'

/** Values of a client written at creation; the owner is always set by the service. */
export interface ClientInput {
  name: string
  siret: string | null
  sectorId: string | null
  address: string | null
  postalCode: string | null
  city: string | null
  country: string | null
  emailDomain: string | null
  citationRule: CitationRule
  anonymizedLabel: string | null
  ownerId?: string
}

/** Fields of a client to change; the others stay as they are. */
export type ClientChange = Partial<ClientInput>

/** Values of a contact written at creation. */
export interface ContactInput {
  name: string
  jobTitle: string | null
  email: string | null
  phone: string | null
}

/** Fields of a contact to change; the others stay as they are. */
export type ContactChange = Partial<ContactInput>

/** Person to contact at a client. */
export interface ClientContact extends ContactInput {
  id: string
}

/** Criteria of the client list; archived clients are left out unless asked for. */
export interface ClientFilter {
  q?: string
  sectorId?: string
  ownerId?: string
  includeArchived?: boolean
  /** Number of clients to skip. */
  offset: number
  /** Most clients returned. */
  limit: number
}

/** Client as a row of the list. */
export interface ClientSummary {
  id: string
  name: string
  sectorId: string | null
  sectorName: string | null
  city: string | null
  ownerId: string
  ownerName: string
  contactCount: number
  /** Number of projects of the client. */
  projectCount: number
  archivedAt: Date | null
}

/** Client as a consultant picks it for a mission: its name, and what the CVs show of it. */
export interface ClientName {
  id: string
  name: string
  /** `null` when the CVs must not mention the client. */
  cvName: string | null
}

/** One page of the client list, with the number of clients matching the criteria. */
export interface ClientPage {
  items: ClientSummary[]
  total: number
}

/** Client with its sector, its owner and its contacts. */
export interface ClientDetail extends Omit<ClientSummary, 'contactCount' | 'projectCount'> {
  siret: string | null
  address: string | null
  postalCode: string | null
  country: string | null
  emailDomain: string | null
  citationRule: CitationRule
  anonymizedLabel: string | null
  createdAt: Date
  contacts: ClientContact[]
}

/** Client row as a write reads it under lock. */
export interface LockedClient {
  archivedAt: Date | null
  sectorId: string | null
  ownerId: string
  citationRule: CitationRule
  anonymizedLabel: string | null
}

/** Reads of the sector and of the owner of a write: the rows stay locked until it ends, so neither can be disabled before the write commits. */
export interface ReferenceLookup {
  /** Whether the sector exists, is enabled and has not been merged into another. */
  isSectorUsable: (id: string) => Promise<boolean>
  /** Whether an active account holding one of the roles has this identifier. */
  isOwnerUsable: (id: string, roles: readonly UserRole[]) => Promise<boolean>
}

/** Check run while the client row is locked by a write; it throws to refuse the write. */
export type ClientGuard = (client: LockedClient, lookup: ReferenceLookup) => void | Promise<void>

/** Check run by a creation, in its transaction; it throws to refuse the write. */
export type ClientCreateCheck = (lookup: ReferenceLookup) => Promise<void>

/** Persistence operations of the clients and of their contacts. */
export interface ClientRepository {
  list: (filter: ClientFilter) => Promise<ClientPage>
  /** Names of the active clients, in order. */
  listNames: () => Promise<ClientName[]>
  findById: (id: string) => Promise<ClientDetail | null>
  /** Creates a client after the check and returns its identifier; a name or SIRET already used throws `ClientDuplicateError`. */
  create: (values: ClientInput & { ownerId: string }, check: ClientCreateCheck) => Promise<string>
  /** Updates the client under a lock on its row, after the guard; `false` when it does not exist. */
  update: (id: string, values: ClientChange, guard: ClientGuard) => Promise<boolean>
  /** Archives or restores a client; `false` when it does not exist. Already in the asked state is a success. */
  setArchived: (id: string, archived: boolean) => Promise<boolean>
  /** Adds a contact under a shared lock on the client, after the guard; `null` when the client does not exist. */
  addContact: (
    clientId: string,
    values: ContactInput,
    guard: ClientGuard,
  ) => Promise<ClientContact | null>
  /** Updates a contact of the client under a shared lock on it; `null` when the client or the contact does not exist. */
  updateContact: (
    clientId: string,
    contactId: string,
    values: ContactChange,
    guard: ClientGuard,
  ) => Promise<ClientContact | null>
  /** Deletes a contact of the client under a shared lock on it; `false` when the client or the contact does not exist. */
  removeContact: (clientId: string, contactId: string, guard: ClientGuard) => Promise<boolean>
}

/** Row of the detail query: a client without its contacts. */
type ClientRow = Omit<ClientDetail, 'contacts'>

/** Contact as the API shows it. */
const toContact = (row: ClientContactRow): ClientContact => ({
  id: row.id,
  name: row.name,
  jobTitle: row.jobTitle,
  email: row.email,
  phone: row.phone,
})

/** Translates a uniqueness violation into the matching duplicate error, rethrows any other error. */
const translateDuplicate = (err: unknown): never => {
  if (isUniqueViolation(err)) {
    throw new ClientDuplicateError(pgConstraint(err) === 'client_siret_key' ? 'siret' : 'name')
  }
  throw err
}

/** Reads on the transaction of a write, each locking the row it reads against changes. */
const lookupOn = (manager: EntityManager): ReferenceLookup => ({
  isSectorUsable: async (id) =>
    (await manager.findOne(Sector, {
      select: { id: true },
      where: { id, active: true, mergedIntoId: IsNull() },
      lock: { mode: 'pessimistic_read' },
    })) !== null,
  isOwnerUsable: (id, roles) => lockActiveWithRole(manager, id, roles),
})

/** Locks the client row against the archiving and returns what the guards read; `null` when it does not exist. */
const lockClient = (
  manager: EntityManager,
  id: string,
  mode: 'pessimistic_read' | 'pessimistic_write',
): Promise<LockedClient | null> =>
  manager.findOne(Client, {
    select: {
      id: true,
      archivedAt: true,
      sectorId: true,
      ownerId: true,
      citationRule: true,
      anonymizedLabel: true,
    },
    where: { id },
    lock: { mode },
  })

/** Adds the criteria of the list to a query on the alias `c`. */
const applyFilter = (
  query: SelectQueryBuilder<Client>,
  { q, sectorId, ownerId, includeArchived }: ClientFilter,
): SelectQueryBuilder<Client> => {
  if (!includeArchived) query.andWhere('c.archivedAt IS NULL')
  if (q) {
    // A SIRET is stored as digits only, and often typed in groups.
    const digits = q.replaceAll(/\s+/g, '')
    const bySiret = /^\d+$/.test(digits)
    query.andWhere(
      `(c.name ILIKE :q
        OR EXISTS (SELECT 1 FROM sector qs WHERE qs.id = c.sector_id AND qs.name_fr ILIKE :q)
        ${bySiret ? 'OR c.siret LIKE :siret' : ''})`,
      { q: `%${escapeLike(q)}%`, ...(bySiret && { siret: `%${digits}%` }) },
    )
  }
  if (sectorId) query.andWhere('c.sectorId = :sectorId', { sectorId })
  if (ownerId) query.andWhere('c.ownerId = :ownerId', { ownerId })
  return query
}

/** Creates the client repository. */
export const createClientRepository = (dataSource: DataSource): ClientRepository => {
  const clients = dataSource.getRepository(Client)
  const contacts = dataSource.getRepository(ClientContactRow)

  /** Query of the columns a summary and a sheet share, with the sector and the owner. */
  const selectBase = () =>
    clients
      .createQueryBuilder('c')
      .leftJoin(Sector, 's', 's.id = c.sectorId')
      .innerJoin(User, 'o', 'o.id = c.ownerId')
      .select('c.id', 'id')
      .addSelect('c.name', 'name')
      .addSelect('c.sectorId', 'sectorId')
      .addSelect('s.nameFr', 'sectorName')
      .addSelect('c.city', 'city')
      .addSelect('c.ownerId', 'ownerId')
      .addSelect(accountLabel('o'), 'ownerName')
      .addSelect('c.archivedAt', 'archivedAt')

  /** Query of the rows of the list: the shared columns and the numbers of contacts and of projects. */
  const selectSummaries = () =>
    selectBase()
      .addSelect(
        (sub) =>
          sub
            .select('cast(count(*) as int)')
            .from(ClientContactRow, 'cc')
            .where('cc.clientId = c.id'),
        'contactCount',
      )
      .addSelect(
        (sub) => sub.select('cast(count(*) as int)').from(Project, 'p').where('p.clientId = c.id'),
        'projectCount',
      )

  /** Query of a sheet: the shared columns and the other ones of the client. */
  const selectDetails = () =>
    selectBase()
      .addSelect('c.siret', 'siret')
      .addSelect('c.address', 'address')
      .addSelect('c.postalCode', 'postalCode')
      .addSelect('c.country', 'country')
      .addSelect('c.emailDomain', 'emailDomain')
      .addSelect('c.citationRule', 'citationRule')
      .addSelect('c.anonymizedLabel', 'anonymizedLabel')
      .addSelect('c.createdAt', 'createdAt')

  /** Runs `work` on the client row locked in the mode given, after the guard; `missing` when the client does not exist. */
  const withLockedClient = <T>(
    id: string,
    mode: 'pessimistic_read' | 'pessimistic_write',
    guard: ClientGuard,
    missing: T,
    work: (manager: EntityManager) => Promise<T>,
  ): Promise<T> =>
    dataSource.transaction(async (manager) => {
      const stored = await lockClient(manager, id, mode)
      if (!stored) return missing
      await guard(stored, lookupOn(manager))
      return work(manager)
    })

  return {
    list: async (filter) => {
      const [items, total] = await Promise.all([
        applyFilter(selectSummaries(), filter)
          .orderBy('lower(c.name)')
          .addOrderBy('c.id')
          .offset(filter.offset)
          .limit(filter.limit)
          .getRawMany<ClientSummary>(),
        applyFilter(clients.createQueryBuilder('c'), filter).getCount(),
      ])
      return { items, total }
    },

    listNames: async () => {
      const rows = await clients
        .createQueryBuilder('c')
        .where('c.archivedAt IS NULL')
        .orderBy('lower(c.name)')
        .getMany()
      return rows.map((client) => ({
        id: client.id,
        name: client.name,
        cvName: citedClientName({ ...client, clientName: client.name }),
      }))
    },

    findById: async (id) => {
      const [row, stored] = await Promise.all([
        selectDetails().where('c.id = :id', { id }).getRawOne<ClientRow>(),
        contacts.find({ where: { clientId: id }, order: { name: 'ASC', id: 'ASC' } }),
      ])
      return row ? { ...row, contacts: stored.map(toContact) } : null
    },

    create: async (values, check) => {
      try {
        return await dataSource.transaction(async (manager) => {
          await check(lookupOn(manager))
          return (await manager.save(manager.create(Client, values))).id
        })
      } catch (err) {
        return translateDuplicate(err)
      }
    },

    update: async (id, values, guard) => {
      try {
        return await withLockedClient(id, 'pessimistic_write', guard, false, async (manager) => {
          await manager.update(Client, { id }, values)
          return true
        })
      } catch (err) {
        return translateDuplicate(err)
      }
    },

    setArchived: async (id, archived) => {
      const result = await clients.update(
        archived ? { id, archivedAt: IsNull() } : { id, archivedAt: Not(IsNull()) },
        { archivedAt: archived ? new Date() : null },
      )
      return !!result.affected || (await clients.existsBy({ id }))
    },

    addContact: (clientId, values, guard) =>
      withLockedClient(clientId, 'pessimistic_read', guard, null, async (manager) =>
        toContact(await manager.save(manager.create(ClientContactRow, { ...values, clientId }))),
      ),

    updateContact: (clientId, contactId, values, guard) =>
      withLockedClient(clientId, 'pessimistic_read', guard, null, async (manager) => {
        const result = await manager.update(ClientContactRow, { id: contactId, clientId }, values)
        if (!result.affected) return null
        return toContact(await manager.findOneByOrFail(ClientContactRow, { id: contactId }))
      }),

    removeContact: (clientId, contactId, guard) =>
      withLockedClient(clientId, 'pessimistic_read', guard, false, async (manager) => {
        const result = await manager.delete(ClientContactRow, { id: contactId, clientId })
        return !!result.affected
      }),
  }
}
