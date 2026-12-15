/** Access to the commercial versions, the shares, their recipients and their views. */
import { CV_DOCUMENT_FORMAT } from 'cvip_cv_render/document'
import type { CvContact, CvSkill } from 'cvip_cv_render/document'
import type { DataSource, EntityManager } from 'typeorm'
import { In, IsNull } from 'typeorm'
import { CvVersion } from '../entities/CvVersion.ts'
import { ShareAttempt } from '../entities/PasswordAttempt.ts'
import { User } from '../entities/User.ts'
import { ShareLink, ShareRecipient, ShareView } from '../entities/Share.ts'
import { clearAttempts, reserveAttempt } from './attempts.ts'
import type { AttemptPolicy } from './attempts.ts'

/** Values of a new version. */
export type NewVersion = Pick<
  CvVersion,
  'consultantId' | 'name' | 'content' | 'layout' | 'sourceUpdatedAt' | 'createdBy'
>

/** Version as listed: without its content and layout. */
export type VersionSummary = Omit<CvVersion, 'content' | 'layout' | 'documentFormat'>

/** Version as listed: its summary and the names and categories of its skills, to tell whether it is outdated. */
export interface VersionListItem extends VersionSummary {
  skills: Pick<CvSkill, 'name' | 'category'>[]
}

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
  version: CvVersion
}

/** Check run on the stored version while its row is locked by a write; it throws to refuse the write. */
export type VersionGuard = (stored: CvVersion) => void

/** Persistence operations of the versions and shares. */
export interface VersionRepository {
  listByConsultant: (consultantId: string) => Promise<VersionListItem[]>
  findById: (id: string) => Promise<CvVersion | null>
  create: (values: NewVersion) => Promise<CvVersion>
  /**
   * Updates the version under a lock on its row, after the guard. Moving it to archived revokes its active
   * shares and recipients in the same transaction.
   */
  update: (
    id: string,
    values: Partial<Pick<CvVersion, 'name' | 'status' | 'content' | 'layout' | 'sourceUpdatedAt'>>,
    guard?: VersionGuard,
  ) => Promise<CvVersion | null>
  /** Creates the share and its recipients, and marks the version as sent, in one transaction after the guard. */
  createShare: (
    values: Pick<ShareLink, 'versionId' | 'expiresAt' | 'allowDownload' | 'createdBy'>,
    recipients: NewRecipient[],
    guard?: VersionGuard,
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
const inCurrentFormat = (version: CvVersion): CvVersion => {
  if (version.documentFormat !== CV_DOCUMENT_FORMAT) {
    throw new Error(
      `Version ${version.id} stored in document format ${version.documentFormat}, this code reads ${CV_DOCUMENT_FORMAT}`,
    )
  }
  return version
}

/** Revokes the shares and recipients of a version still active; those already revoked keep their date. */
const revokeActiveShares = async (manager: EntityManager, versionId: string) => {
  const linkIds = (
    await manager.find(ShareLink, { select: { id: true }, where: { versionId } })
  ).map((link) => link.id)
  if (linkIds.length === 0) return
  const at = new Date()
  await manager.update(ShareLink, { versionId, revokedAt: IsNull() }, { revokedAt: at })
  await manager.update(
    ShareRecipient,
    { linkId: In(linkIds), revokedAt: IsNull() },
    { revokedAt: at },
  )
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
    listByConsultant: async (consultantId) => {
      const rows = await versions.find({
        select: {
          id: true,
          consultantId: true,
          name: true,
          status: true,
          content: true,
          sourceUpdatedAt: true,
          createdBy: true,
          createdAt: true,
          updatedAt: true,
        },
        where: { consultantId },
        order: { updatedAt: 'DESC' },
      })
      return rows.map(({ content, ...summary }) => ({
        ...summary,
        skills: content.skills.map(({ name, category }) => ({ name, category })),
      }))
    },
    findById: async (id) => {
      const version = await versions.findOneBy({ id })
      return version && inCurrentFormat(version)
    },
    create: (values) =>
      versions.save(
        versions.create({ ...values, status: 'draft', documentFormat: CV_DOCUMENT_FORMAT }),
      ),
    update: (id, values, guard) =>
      dataSource.transaction(async (manager) => {
        const stored = await manager.findOne(CvVersion, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        })
        if (!stored) return null
        guard?.(stored)
        const written =
          values.content || values.layout ? { documentFormat: CV_DOCUMENT_FORMAT } : {}
        await manager.update(CvVersion, { id }, { ...values, ...written })
        if (values.status === 'archived' && stored.status !== 'archived') {
          await revokeActiveShares(manager, id)
        }
        const version = await manager.findOneBy(CvVersion, { id })
        return version && inCurrentFormat(version)
      }),

    createShare: (values, newRecipients, guard) =>
      dataSource.transaction(async (manager) => {
        if (guard) {
          const stored = await manager.findOne(CvVersion, {
            select: { id: true, status: true },
            where: { id: values.versionId },
            lock: { mode: 'pessimistic_write' },
          })
          if (stored) guard(stored)
        }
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
