/** Access to the shares of the versions, their recipients, their views and the access requests. */
import type { DataSource, EntityManager, SelectQueryBuilder } from 'typeorm'
import { IsNull } from 'typeorm'
import { AccessRequest } from '../entities/AccessRequest.ts'
import { Client } from '../entities/Client.ts'
import { Consultant } from '../entities/Consultant.ts'
import { CvVersion } from '../entities/CvVersion.ts'
import type { CvVersionStatus } from '../entities/CvVersion.ts'
import { ShareAttempt } from '../entities/PasswordAttempt.ts'
import { ShareLink, ShareRecipient, ShareView } from '../entities/Share.ts'
import { User } from '../entities/User.ts'
import { VersionNotFoundError } from '../services/cv.errors.ts'
import { escapeLike } from '../utils/validation.ts'
import { clearAttempts, reserveAttempt } from './attempts.ts'
import type { AttemptPolicy } from './attempts.ts'
import { decided, lockLink, revokeRecipient, revokeShares } from './share-revocation.ts'
import { accountLabel } from './user.repository.ts'
import { inCurrentFormat, lockVersion } from './version-lock.ts'
import type { VersionGuard } from './version-lock.ts'

/** Recipient to create, with the hashes of its token and password. */
export interface NewRecipient {
  name: string
  email: string
  tokenHash: string
  passwordHash: string
}

/** Recipient with its view statistics. */
export interface RecipientWithViews extends ShareRecipient {
  views: number
  downloads: number
  lastViewedAt: Date | null
}

/** Share and its recipients. */
export interface ShareWithRecipients extends ShareLink {
  recipients: RecipientWithViews[]
}

/** Version a share or a request is about, with its consultant. */
export interface SharedVersion {
  version: { id: string; name: string; status: CvVersionStatus }
  consultant: { id: string; firstName: string; lastName: string }
}

/** Share as listed outside its version: with that version, its consultant and its client. */
export interface ListedShare extends ShareWithRecipients, SharedVersion {
  client: { id: string; name: string } | null
}

/** Criteria of the list of the shares. */
export interface ShareFilter {
  /** Text looked for in the consultant, the version, the client and the recipients. */
  q?: string
  consultantId?: string
  /** Shares of the versions prepared for this client. */
  clientId?: string
  /** Also the expired and revoked shares. */
  includeEnded?: boolean
  limit: number
  offset: number
}

/** One page of the shares, with the number of shares matching the criteria. */
export interface SharePage {
  items: ListedShare[]
  total: number
}

/** Personal link locked by too many wrong passwords. */
export interface LockedLink extends SharedVersion {
  recipientId: string
  recipientName: string
  /** Client the version was prepared for, `null` for none. */
  client: { id: string; name: string } | null
  lockedAt: Date
}

/** Recipient reached by its URL token, with its share and version. */
export interface RecipientAccess {
  recipient: ShareRecipient & { passwordHash: string }
  link: ShareLink
  version: Omit<CvVersion, 'sourceContent'>
}

/** Person asking for an access. */
export interface AccessRequester {
  name: string
  email: string
  company: string
}

/** Access request waiting for a decision. */
export interface PendingAccessRequest extends AccessRequester, SharedVersion {
  id: string
  createdAt: Date
  /** Name of the recipient whose link was used to ask. */
  askedFrom: string
  /** Account that shared the version, or `null` when unknown. */
  sharedBy: string | null
  share: Pick<ShareLink, 'id' | 'expiresAt' | 'revokedAt'>
}

/** Check run on a share and its number of active recipients while its row is locked; it throws to refuse the write. */
export type ShareGuard = (link: ShareLink, activeRecipients: number) => void

/** Checks of a write on a share: on its version and consultant, then on the share itself. */
export interface ShareWriteGuards {
  version: VersionGuard
  share: ShareGuard
}

/** Share and the recipients just added to it. */
export interface IssuedShare {
  link: ShareLink
  recipients: ShareRecipient[]
}

/** Persistence operations of the shares and of the access requests. */
export interface ShareRepository {
  /** Creates the share and its recipients, and marks the version as sent, in one transaction after the guard. */
  create: (
    values: Pick<ShareLink, 'versionId' | 'expiresAt' | 'allowDownload' | 'createdBy'>,
    recipients: NewRecipient[],
    guard: VersionGuard,
  ) => Promise<IssuedShare>
  listByVersion: (versionId: string) => Promise<ShareWithRecipients[]>
  /** Shares of every version matching the criteria, the most recent first. */
  list: (filter: ShareFilter) => Promise<SharePage>
  /** Moves the end of the share under a lock, after the guards; `null` when it does not exist. */
  setExpiry: (
    id: string,
    expiresAt: Date,
    guards: ShareWriteGuards,
  ) => Promise<ShareWithRecipients | null>
  /** Adds recipients to the share under a lock, after the guards; `null` when it does not exist. */
  addRecipients: (
    id: string,
    recipients: NewRecipient[],
    guards: ShareWriteGuards,
  ) => Promise<IssuedShare | null>
  /** Cuts a share for this user and refuses the requests waiting on it; `false` if already cut or unknown. */
  revoke: (id: string, by: string) => Promise<boolean>
  /** Same for one recipient. */
  revokeRecipient: (id: string, by: string) => Promise<boolean>
  findRecipientByTokenHash: (tokenHash: string) => Promise<RecipientAccess | null>
  /** Counts a password attempt from this address before the check; `false` while it is locked. */
  reservePasswordAttempt: (
    recipientId: string,
    clientAddress: string,
    policy: AttemptPolicy,
  ) => Promise<boolean>
  recordPasswordSuccess: (recipientId: string, clientAddress: string) => Promise<void>
  recordView: (recipientId: string, downloaded: boolean, userAgent: string | null) => Promise<void>
  /**
   * Keeps a request made from the link of this recipient, unless the same e-mail already waits on the share;
   * `false` when the share already holds `maxPending` requests or the access was cut meanwhile.
   */
  createRequest: (
    recipient: Pick<ShareRecipient, 'id' | 'linkId'>,
    requester: AccessRequester,
    maxPending: number,
  ) => Promise<boolean>
  /** Links locked since `since` and still usable, the latest first. */
  listLocked: (since: Date) => Promise<LockedLink[]>
  /** Requests waiting for a decision, the oldest first. */
  listPendingRequests: () => Promise<PendingAccessRequest[]>
  /** Request waiting for a decision, or `null` when unknown or already decided. */
  findPendingRequest: (id: string) => Promise<PendingAccessRequest | null>
  /**
   * Accepts a pending request in one transaction, after the guards: its author becomes a recipient of the share, or
   * of a new share of the same version ending at `ownEnd`. `null` when the request is no longer pending.
   */
  acceptRequest: (
    request: Pick<PendingAccessRequest, 'id' | 'share' | 'version'>,
    recipient: NewRecipient,
    decision: { decidedBy: string; ownEnd: Date | null },
    guards: ShareWriteGuards,
  ) => Promise<IssuedShare | null>
  /** Refuses a pending request and erases its author; `false` when it is no longer pending. */
  refuseRequest: (id: string, decidedBy: string) => Promise<boolean>
}

/** Subject of the password attempts on a personal link. */
const RECIPIENT_SUBJECT = { property: 'recipientId', column: 'recipient_id' }

/** Columns of the version and of the consultant of a share, read by `toSharedVersion`. */
interface SharedVersionRow {
  version_id: string
  version_name: string
  version_status: CvVersionStatus
  consultant_id: string
  first_name: string
  last_name: string
}

const SHARED_VERSION_COLUMNS = [
  'v.id AS version_id',
  'v.name AS version_name',
  'v.status AS version_status',
  'c.id AS consultant_id',
  'c.first_name AS first_name',
  'c.last_name AS last_name',
]

/** Client of a row of the shares, `null` for a version prepared for none. */
const toClient = (row: { client_id: string | null; client_name: string | null }) =>
  row.client_id && row.client_name ? { id: row.client_id, name: row.client_name } : null

/** Version and consultant of a row of the shares or of the requests. */
const toSharedVersion = (row: SharedVersionRow): SharedVersion => ({
  version: { id: row.version_id, name: row.version_name, status: row.version_status },
  consultant: { id: row.consultant_id, firstName: row.first_name, lastName: row.last_name },
})

/** Shares completed with their recipients and the views of each one. */
const withRecipients = async <T extends ShareLink>(
  manager: EntityManager,
  shares: T[],
): Promise<(T & { recipients: RecipientWithViews[] })[]> => {
  if (shares.length === 0) return []
  const ids = shares.map((share) => share.id)
  const { entities, raw } = await manager
    .createQueryBuilder(ShareRecipient, 'r')
    .leftJoin(ShareView, 'w', 'w.recipient_id = r.id')
    .addSelect('count(w.id) FILTER (WHERE NOT w.downloaded)::int', 'views')
    .addSelect('count(w.id) FILTER (WHERE w.downloaded)::int', 'downloads')
    .addSelect('max(w.viewed_at)', 'last_viewed_at')
    .where('r.link_id IN (:...ids)', { ids })
    .groupBy('r.id')
    .orderBy('r.created_at')
    .addOrderBy('r.id')
    .getRawAndEntities<{ views: number; downloads: number; last_viewed_at: Date | null }>()
  const byLink = new Map<string, RecipientWithViews[]>(ids.map((id) => [id, []]))
  entities.forEach((recipient, i) => {
    const stat = raw[i]
    byLink.get(recipient.linkId)?.push({
      ...recipient,
      views: stat?.views ?? 0,
      downloads: stat?.downloads ?? 0,
      lastViewedAt: stat?.last_viewed_at ?? null,
    })
  })
  return shares.map((share) => ({ ...share, recipients: byLink.get(share.id) ?? [] }))
}

/** SQL condition of a share `l` that still opens. */
const OPEN_SHARE = 'l.revoked_at IS NULL AND l.expires_at > now()'

/** Adds the criteria of the list to a query on the shares `l`, their version `v`, its consultant `c` and client `cl`. */
const applyFilter = (
  query: SelectQueryBuilder<ShareLink>,
  { q, consultantId, clientId, includeEnded }: ShareFilter,
): SelectQueryBuilder<ShareLink> => {
  if (!includeEnded) query.andWhere(OPEN_SHARE)
  if (consultantId) query.andWhere('v.consultant_id = :consultantId', { consultantId })
  if (clientId) query.andWhere('v.client_id = :clientId', { clientId })
  if (q) {
    query.andWhere(
      `(c.first_name || ' ' || c.last_name ILIKE :like OR c.last_name || ' ' || c.first_name ILIKE :like
        OR v.name ILIKE :like OR cl.name ILIKE :like
        OR EXISTS (SELECT 1 FROM share_recipient sr
                   WHERE sr.link_id = l.id AND (sr.name ILIKE :like OR sr.email ILIKE :like)))`,
      { like: `%${escapeLike(q)}%` },
    )
  }
  return query
}

/** Adds recipients to a share. */
const insertRecipients = (
  manager: EntityManager,
  linkId: string,
  recipients: NewRecipient[],
): Promise<ShareRecipient[]> =>
  manager.save(
    recipients.map((recipient) => manager.create(ShareRecipient, { ...recipient, linkId })),
  )

/** Share locked against another write, after the guards have run on its version and on itself; `null` when it does not exist. */
const lockShare = async (
  manager: EntityManager,
  id: string,
  guards: ShareWriteGuards,
): Promise<ShareLink | null> => {
  // The version first, as every write on it does: archiving it locks the version, then revokes its shares.
  const found = await manager.findOne(ShareLink, { select: { versionId: true }, where: { id } })
  if (!found || !(await lockVersion(manager, found.versionId, guards.version))) return null
  const link = await lockLink(manager, id)
  if (link) {
    guards.share(link, await manager.countBy(ShareRecipient, { linkId: id, revokedAt: IsNull() }))
  }
  return link
}

/** Creates the share repository. */
export const createShareRepository = (dataSource: DataSource): ShareRepository => {
  const links = dataSource.getRepository(ShareLink)
  const recipients = dataSource.getRepository(ShareRecipient)
  const attempts = dataSource.getRepository(ShareAttempt)
  const requests = dataSource.getRepository(AccessRequest)

  /** Creates a share of a version already locked, and marks the version as sent. */
  const insertShare = async (
    manager: EntityManager,
    values: Pick<ShareLink, 'versionId' | 'expiresAt' | 'allowDownload' | 'createdBy'>,
    newRecipients: NewRecipient[],
  ): Promise<IssuedShare> => {
    const link = await manager.save(manager.create(ShareLink, values))
    const saved = await insertRecipients(manager, link.id, newRecipients)
    await manager.update(CvVersion, { id: values.versionId }, { status: 'sent' })
    return { link, recipients: saved }
  }

  /** Query on the shares, with their version `v`, its consultant `c` and its client `cl`. */
  const selectShares = () =>
    links
      .createQueryBuilder('l')
      .innerJoin(CvVersion, 'v', 'v.id = l.version_id')
      .innerJoin(Consultant, 'c', 'c.id = v.consultant_id')
      .leftJoin(Client, 'cl', 'cl.id = v.client_id')

  /** Requests waiting for a decision, all or the one of this identifier. */
  const readPendingRequests = async (id?: string): Promise<PendingAccessRequest[]> => {
    const query = requests
      .createQueryBuilder('q')
      .innerJoin(ShareRecipient, 'r', 'r.id = q.recipient_id')
      .innerJoin(ShareLink, 'l', 'l.id = r.link_id')
      .innerJoin(CvVersion, 'v', 'v.id = l.version_id')
      .innerJoin(Consultant, 'c', 'c.id = v.consultant_id')
      .leftJoin(User, 'u', 'u.id = l.created_by')
      .select([
        'q.id AS id',
        'q.name AS name',
        'q.email AS email',
        'q.company AS company',
        'q.created_at AS created_at',
        'r.name AS asked_from',
        'l.id AS link_id',
        'l.expires_at AS expires_at',
        'l.revoked_at AS revoked_at',
        ...SHARED_VERSION_COLUMNS,
      ])
      .addSelect(accountLabel('u'), 'shared_by')
      .where("q.status = 'pending'")
      .orderBy('q.created_at')
      .addOrderBy('q.id')
    if (id) query.andWhere('q.id = :id', { id })
    const rows = await query.getRawMany<
      SharedVersionRow &
        AccessRequester & {
          id: string
          created_at: Date
          asked_from: string
          shared_by: string | null
          link_id: string
          expires_at: Date
          revoked_at: Date | null
        }
    >()
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      company: row.company,
      createdAt: row.created_at,
      askedFrom: row.asked_from,
      sharedBy: row.shared_by,
      share: { id: row.link_id, expiresAt: row.expires_at, revokedAt: row.revoked_at },
      ...toSharedVersion(row),
    }))
  }

  return {
    create: (values, newRecipients, guard) =>
      dataSource.transaction(async (manager) => {
        if (!(await lockVersion(manager, values.versionId, guard))) throw new VersionNotFoundError()
        return insertShare(manager, values, newRecipients)
      }),

    listByVersion: async (versionId) =>
      withRecipients(
        dataSource.manager,
        await links.find({ where: { versionId }, order: { createdAt: 'DESC' } }),
      ),

    list: async (filter) => {
      const [rows, total] = await Promise.all([
        applyFilter(selectShares(), filter)
          .select(['l.id AS link_id', 'cl.id AS client_id', 'cl.name AS client_name'])
          .addSelect(SHARED_VERSION_COLUMNS)
          .orderBy('l.created_at', 'DESC')
          .addOrderBy('l.id')
          .offset(filter.offset)
          .limit(filter.limit)
          .getRawMany<
            SharedVersionRow & {
              link_id: string
              client_id: string | null
              client_name: string | null
            }
          >(),
        applyFilter(selectShares(), filter).getCount(),
      ])
      // TypeORM reads the whole table for an empty `where`.
      if (rows.length === 0) return { items: [], total }
      const found = await withRecipients(
        dataSource.manager,
        await links.find({ where: rows.map((row) => ({ id: row.link_id })) }),
      )
      const byId = new Map(found.map((share) => [share.id, share]))
      const items = rows.flatMap((row) => {
        const share = byId.get(row.link_id)
        if (!share) return []
        return [{ ...share, ...toSharedVersion(row), client: toClient(row) }]
      })
      return { items, total }
    },

    setExpiry: (id, expiresAt, guards) =>
      dataSource.transaction(async (manager) => {
        const link = await lockShare(manager, id, guards)
        if (!link) return null
        await manager.update(ShareLink, { id }, { expiresAt })
        const [share] = await withRecipients(manager, [{ ...link, expiresAt }])
        return share ?? null
      }),

    addRecipients: (id, newRecipients, guards) =>
      dataSource.transaction(async (manager) => {
        const link = await lockShare(manager, id, guards)
        return link && { link, recipients: await insertRecipients(manager, id, newRecipients) }
      }),

    revoke: (id, by) =>
      dataSource.transaction(async (manager) => {
        const link = await lockLink(manager, id)
        if (!link || link.revokedAt) return false
        await revokeShares(manager, [id], by)
        return true
      }),
    revokeRecipient: (id, by) =>
      dataSource.transaction((manager) => revokeRecipient(manager, id, by)),

    findRecipientByTokenHash: async (tokenHash) => {
      const recipient = (await recipients
        .createQueryBuilder('r')
        .addSelect('r.passwordHash')
        .innerJoinAndMapOne('r.link', ShareLink, 'l', 'l.id = r.link_id')
        .innerJoinAndMapOne('r.version', CvVersion, 'cv', 'cv.id = l.version_id')
        .where('r.token_hash = :tokenHash', { tokenHash })
        .getOne()) as
        (ShareRecipient & { passwordHash: string; link: ShareLink; version: CvVersion }) | null
      if (!recipient) return null
      const { link, version, ...rest } = recipient
      return { recipient: rest, link, version: inCurrentFormat(version) }
    },

    reservePasswordAttempt: (recipientId, clientAddress, policy) =>
      reserveAttempt(attempts, RECIPIENT_SUBJECT, recipientId, clientAddress, policy),
    recordPasswordSuccess: (recipientId, clientAddress) =>
      clearAttempts(attempts, RECIPIENT_SUBJECT, recipientId, clientAddress),

    recordView: async (recipientId, downloaded, userAgent) => {
      await dataSource.getRepository(ShareView).insert({ recipientId, downloaded, userAgent })
    },

    createRequest: (recipient, requester, maxPending) =>
      dataSource.transaction(async (manager) => {
        // Locked: two requests sent together would otherwise both pass the count.
        const link = await lockLink(manager, recipient.linkId)
        // Cut since the page was read: a request kept now would wait on a closed access.
        const open = await manager.existsBy(ShareRecipient, {
          id: recipient.id,
          revokedAt: IsNull(),
        })
        if (!link || link.revokedAt || !open) return false
        const pending = await manager
          .createQueryBuilder(AccessRequest, 'q')
          .innerJoin(ShareRecipient, 'r', 'r.id = q.recipient_id')
          .where('r.link_id = :linkId', { linkId: recipient.linkId })
          .andWhere("q.status = 'pending'")
          .getMany()
        if (pending.some((request) => request.email === requester.email)) return true
        if (pending.length >= maxPending) return false
        await manager.insert(AccessRequest, { ...requester, recipientId: recipient.id })
        return true
      }),

    listLocked: async (since) => {
      const rows = await selectShares()
        .innerJoin(ShareRecipient, 'r', 'r.link_id = l.id AND r.revoked_at IS NULL')
        .innerJoin(ShareAttempt, 'a', 'a.recipient_id = r.id AND a.locked_until IS NOT NULL')
        .select([
          'r.id AS recipient_id',
          'r.name AS recipient_name',
          'cl.id AS client_id',
          'cl.name AS client_name',
          ...SHARED_VERSION_COLUMNS,
        ])
        // One line per recipient, whatever the number of addresses that were locked.
        .addSelect('max(a.last_attempt_at)', 'locked_at')
        .where(OPEN_SHARE)
        .andWhere('a.last_attempt_at >= :since', { since })
        .groupBy('r.id')
        .addGroupBy('v.id')
        .addGroupBy('c.id')
        .addGroupBy('cl.id')
        .orderBy('locked_at', 'DESC')
        .addOrderBy('r.id')
        .getRawMany<
          SharedVersionRow & {
            recipient_id: string
            recipient_name: string
            client_id: string | null
            client_name: string | null
            locked_at: Date
          }
        >()
      return rows.map((row) => ({
        ...toSharedVersion(row),
        recipientId: row.recipient_id,
        recipientName: row.recipient_name,
        client: toClient(row),
        lockedAt: row.locked_at,
      }))
    },

    listPendingRequests: () => readPendingRequests(),
    findPendingRequest: async (id) => (await readPendingRequests(id))[0] ?? null,

    acceptRequest: ({ id, share, version }, recipient, { decidedBy, ownEnd }, guards) =>
      dataSource.transaction(async (manager) => {
        /** Marks the request as accepted; `false` when another decision came first. */
        const accept = async () =>
          (
            await manager.update(
              AccessRequest,
              { id, status: 'pending' },
              decided('accepted', decidedBy),
            )
          ).affected === 1
        if (!ownEnd) {
          const link = await lockShare(manager, share.id, guards)
          if (!link || !(await accept())) return null
          return { link, recipients: await insertRecipients(manager, link.id, [recipient]) }
        }
        if (!(await lockVersion(manager, version.id, guards.version)) || !(await accept()))
          return null
        const { allowDownload } = await manager.findOneByOrFail(ShareLink, { id: share.id })
        return insertShare(
          manager,
          { versionId: version.id, expiresAt: ownEnd, allowDownload, createdBy: decidedBy },
          [recipient],
        )
      }),

    refuseRequest: async (id, decidedBy) =>
      (await requests.update({ id, status: 'pending' }, decided('refused', decidedBy))).affected ===
      1,
  }
}
