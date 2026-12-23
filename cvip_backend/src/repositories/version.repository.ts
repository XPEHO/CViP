/** Access to the commercial versions, the shares, their recipients and their views. */
import { CV_DOCUMENT_FORMAT } from 'cvip_cv_render/document'
import type { CvContact } from 'cvip_cv_render/document'
import type { DataSource, EntityManager } from 'typeorm'
import { IsNull } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import { CvVersion } from '../entities/CvVersion.ts'
import { ShareAttempt } from '../entities/PasswordAttempt.ts'
import { User } from '../entities/User.ts'
import { ShareLink, ShareRecipient, ShareView } from '../entities/Share.ts'
import { VersionInvalidReferenceError, VersionNotFoundError } from '../services/cv.errors.ts'
import { clearAttempts, reserveAttempt } from './attempts.ts'
import type { AttemptPolicy } from './attempts.ts'
import { isClientActive } from './client-lock.ts'
import { revokeActiveShares } from './share-revocation.ts'

/** Values of a new version. */
export type NewVersion = Pick<
  CvVersion,
  | 'consultantId'
  | 'clientId'
  | 'name'
  | 'content'
  | 'layout'
  | 'sourceContent'
  | 'sourceUpdatedAt'
  | 'createdBy'
>

/** Version as listed: with the contents that tell whether it is outdated, without its layout. */
export type VersionListItem = Omit<CvVersion, 'layout' | 'documentFormat'>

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

/** Recipient reached by its URL token, with its share and version. */
export interface RecipientAccess {
  recipient: ShareRecipient & { passwordHash: string }
  link: ShareLink
  version: Omit<CvVersion, 'sourceContent'>
}

/** State of the consultant of a version, read under a shared lock on their row. */
export type ConsultantState = Pick<Consultant, 'active'>

/** Check run on the consultant of a write while their row is locked; it throws to refuse the write. */
export type ConsultantGuard = (consultant: ConsultantState) => void

/** Check run on the stored version and its consultant while their rows are locked by a write; it throws to refuse the write. */
export type VersionGuard = (stored: CvVersion, consultant: ConsultantState) => void

/** Persistence operations of the versions and shares. */
export interface VersionRepository {
  listByConsultant: (consultantId: string) => Promise<VersionListItem[]>
  findById: (id: string) => Promise<CvVersion | null>
  /** Whether the consultant is still active, read without a lock: the first check before a write. */
  consultantState: (consultantId: string) => Promise<ConsultantState>
  /**
   * Creates a draft in one transaction, after the guard run under a shared lock on the consultant. Its client must
   * be active (`VersionInvalidReferenceError` otherwise), unless it is `keptClientId`, the client of the version copied.
   */
  create: (
    values: NewVersion,
    guard: ConsultantGuard,
    keptClientId?: string | null,
  ) => Promise<CvVersion>
  /**
   * Updates the version under a lock on its row, after the guard. Moving it to archived revokes its active
   * shares and recipients in the same transaction. A new client must be active (`VersionInvalidReferenceError`).
   */
  update: (
    id: string,
    values: Partial<
      Pick<
        CvVersion,
        'name' | 'status' | 'clientId' | 'content' | 'layout' | 'sourceContent' | 'sourceUpdatedAt'
      >
    >,
    guard: VersionGuard,
  ) => Promise<CvVersion | null>
  /** Deletes the version, its shares and their views, after the guard; `false` when it does not exist. */
  remove: (id: string, guard: VersionGuard) => Promise<boolean>
  /** Creates the share and its recipients, and marks the version as sent, in one transaction after the guard. */
  createShare: (
    values: Pick<ShareLink, 'versionId' | 'expiresAt' | 'allowDownload' | 'createdBy'>,
    recipients: NewRecipient[],
    guard: VersionGuard,
  ) => Promise<{ link: ShareLink; recipients: ShareRecipient[] }>
  listShares: (versionId: string) => Promise<ShareWithRecipients[]>
  revokeShare: (id: string) => Promise<boolean>
  revokeRecipient: (id: string) => Promise<boolean>
  findRecipientByTokenHash: (tokenHash: string) => Promise<RecipientAccess | null>
  /** Counts a password attempt from this address before the check; `false` while it is locked. */
  reservePasswordAttempt: (
    recipientId: string,
    clientAddress: string,
    policy: AttemptPolicy,
  ) => Promise<boolean>
  recordPasswordSuccess: (recipientId: string, clientAddress: string) => Promise<void>
  recordView: (recipientId: string, downloaded: boolean, userAgent: string | null) => Promise<void>
  /** Business engineer details of an account (name, e-mail, phone), or `null` if it no longer exists or is disabled. */
  findContact: (userId: string) => Promise<CvContact | null>
}

/** The version, refused when it is stored in a format this code does not read (never rendered half-understood). */
const inCurrentFormat = <T extends Pick<CvVersion, 'id' | 'documentFormat'>>(version: T): T => {
  if (version.documentFormat !== CV_DOCUMENT_FORMAT) {
    throw new Error(
      `Version ${version.id} stored in document format ${version.documentFormat}, this code reads ${CV_DOCUMENT_FORMAT}`,
    )
  }
  return version
}

/**
 * Consultant read under a shared lock: the deactivation of the account updates this row, so a write that
 * starts before it commits finishes first and one that starts after it reads the consultant as deactivated.
 */
const lockConsultant = async (manager: EntityManager, id: string): Promise<ConsultantState> =>
  manager.findOneOrFail(Consultant, {
    select: { id: true, active: true },
    where: { id },
    lock: { mode: 'pessimistic_read' },
  })

/** Refuses a client unknown or archived. */
const requireActiveClient = async (manager: EntityManager, id: string): Promise<void> => {
  if (!(await isClientActive(manager, id))) throw new VersionInvalidReferenceError()
}

/**
 * Version locked against another write, after its guard has run on it and on its consultant, or `null` when it
 * does not exist: the first step of every write on a stored version.
 */
const lockVersion = async (
  manager: EntityManager,
  id: string,
  guard: VersionGuard,
): Promise<CvVersion | null> => {
  const stored = await manager.findOne(CvVersion, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  })
  if (stored) guard(stored, await lockConsultant(manager, stored.consultantId))
  return stored
}

/** Version with its client and the master content it is compared to. */
const findWithClient = async (manager: EntityManager, id: string): Promise<CvVersion | null> => {
  const version = await manager
    .createQueryBuilder(CvVersion, 'v')
    .addSelect('v.sourceContent')
    .leftJoin('v.client', 'client')
    .addSelect(['client.id', 'client.name'])
    .where('v.id = :id', { id })
    .getOne()
  return version && inCurrentFormat(version)
}

/** Subject of the password attempts on a personal link. */
const RECIPIENT_SUBJECT = { property: 'recipientId', column: 'recipient_id' }

/** Creates the version repository. */
export const createVersionRepository = (dataSource: DataSource): VersionRepository => {
  const versions = dataSource.getRepository(CvVersion)
  const links = dataSource.getRepository(ShareLink)
  const recipients = dataSource.getRepository(ShareRecipient)
  const attempts = dataSource.getRepository(ShareAttempt)

  return {
    listByConsultant: (consultantId) =>
      versions.find({
        select: {
          id: true,
          consultantId: true,
          clientId: true,
          client: { id: true, name: true },
          name: true,
          status: true,
          content: true,
          sourceContent: true,
          sourceUpdatedAt: true,
          createdBy: true,
          createdAt: true,
          updatedAt: true,
        },
        where: { consultantId },
        relations: { client: true },
        order: { updatedAt: 'DESC' },
      }),
    consultantState: (consultantId) =>
      dataSource.getRepository(Consultant).findOneOrFail({
        select: { id: true, active: true },
        where: { id: consultantId },
      }),
    findById: (id) => findWithClient(dataSource.manager, id),
    create: (values, guard, keptClientId = null) =>
      dataSource.transaction(async (manager) => {
        guard(await lockConsultant(manager, values.consultantId))
        const { clientId } = values
        if (clientId && clientId !== keptClientId) await requireActiveClient(manager, clientId)
        const { id } = await manager.save(
          manager.create(CvVersion, {
            ...values,
            status: 'draft',
            documentFormat: CV_DOCUMENT_FORMAT,
          }),
        )
        const version = await findWithClient(manager, id)
        if (!version) throw new VersionNotFoundError()
        return version
      }),
    update: (id, values, guard) =>
      dataSource.transaction(async (manager) => {
        const stored = await lockVersion(manager, id, guard)
        if (!stored) return null
        if (values.clientId && values.clientId !== stored.clientId) {
          await requireActiveClient(manager, values.clientId)
        }
        const written =
          values.content || values.layout ? { documentFormat: CV_DOCUMENT_FORMAT } : {}
        await manager.update(CvVersion, { id }, { ...values, ...written })
        if (values.status === 'archived' && stored.status !== 'archived') {
          await revokeActiveShares(manager, [id])
        }
        return findWithClient(manager, id)
      }),
    remove: (id, guard) =>
      dataSource.transaction(async (manager) => {
        if (!(await lockVersion(manager, id, guard))) return false
        await manager.delete(CvVersion, { id })
        return true
      }),

    createShare: (values, newRecipients, guard) =>
      dataSource.transaction(async (manager) => {
        if (!(await lockVersion(manager, values.versionId, guard))) throw new VersionNotFoundError()
        const link = await manager.save(manager.create(ShareLink, values))
        const saved = await manager.save(
          newRecipients.map((recipient) =>
            manager.create(ShareRecipient, { ...recipient, linkId: link.id }),
          ),
        )
        await manager.update(CvVersion, { id: values.versionId }, { status: 'sent' })
        return { link, recipients: saved }
      }),

    listShares: async (versionId) => {
      const shares = await links.find({ where: { versionId }, order: { createdAt: 'DESC' } })
      if (shares.length === 0) return []
      const rows = await recipients
        .createQueryBuilder('r')
        .leftJoin(ShareView, 'v', 'v.recipient_id = r.id')
        .select('r.id', 'id')
        .addSelect('count(v.id) FILTER (WHERE NOT v.downloaded)::int', 'views')
        .addSelect('count(v.id) FILTER (WHERE v.downloaded)::int', 'downloads')
        .addSelect('max(v.viewed_at)', 'last_viewed_at')
        .where('r.link_id IN (:...ids)', { ids: shares.map((s) => s.id) })
        .groupBy('r.id')
        .getRawMany<{ id: string; views: number; downloads: number; last_viewed_at: Date | null }>()
      const stats = new Map(rows.map((row) => [row.id, row]))
      const byLink = new Map<string, RecipientWithViews[]>()
      for (const recipient of await recipients.find({
        where: shares.map((s) => ({ linkId: s.id })),
        order: { createdAt: 'ASC' },
      })) {
        const stat = stats.get(recipient.id)
        const list = byLink.get(recipient.linkId) ?? []
        list.push({
          ...recipient,
          views: stat?.views ?? 0,
          downloads: stat?.downloads ?? 0,
          lastViewedAt: stat?.last_viewed_at ?? null,
        })
        byLink.set(recipient.linkId, list)
      }
      return shares.map((share) => ({ ...share, recipients: byLink.get(share.id) ?? [] }))
    },

    revokeShare: async (id) =>
      (await links.update({ id, revokedAt: IsNull() }, { revokedAt: new Date() })).affected === 1,
    revokeRecipient: async (id) =>
      (await recipients.update({ id, revokedAt: IsNull() }, { revokedAt: new Date() })).affected ===
      1,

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
    findContact: async (userId) => {
      const user = await dataSource.getRepository(User).findOne({
        where: { id: userId, active: true },
        select: { email: true, name: true, phone: true },
      })
      return user && { name: user.name, email: user.email, phone: user.phone }
    },
  }
}
