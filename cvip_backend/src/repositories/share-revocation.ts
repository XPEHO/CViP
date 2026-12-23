/** Revocation of the shares of versions, shared by the repositories that must cut the links in their own transaction. */
import type { EntityManager } from 'typeorm'
import { In, IsNull } from 'typeorm'
import { AccessRequest } from '../entities/AccessRequest.ts'
import { CvVersion } from '../entities/CvVersion.ts'
import { ShareLink, ShareRecipient } from '../entities/Share.ts'

/** Values of a decided access request: its author is erased, the decision stays. */
export const decided = (status: 'accepted' | 'refused', decidedBy: string) => ({
  status,
  decidedBy,
  decidedAt: new Date(),
  name: null,
  email: null,
  company: null,
})

/** Refuses the access requests that wait on these recipients, in the name of the user who cuts their access. */
const refuseWaiting = async (manager: EntityManager, recipientIds: string[], by: string) => {
  if (recipientIds.length === 0) return
  await manager.update(
    AccessRequest,
    { recipientId: In(recipientIds), status: 'pending' },
    decided('refused', by),
  )
}

/** Cuts these shares for this user: shares and recipients still active are revoked, waiting requests are refused. */
export const revokeShares = async (manager: EntityManager, linkIds: string[], by: string) => {
  if (linkIds.length === 0) return
  const at = new Date()
  await manager.update(ShareLink, { id: In(linkIds), revokedAt: IsNull() }, { revokedAt: at })
  await manager.update(
    ShareRecipient,
    { linkId: In(linkIds), revokedAt: IsNull() },
    { revokedAt: at },
  )
  const recipients = await manager.find(ShareRecipient, {
    select: { id: true },
    where: { linkId: In(linkIds) },
  })
  await refuseWaiting(
    manager,
    recipients.map(({ id }) => id),
    by,
  )
}

/** Cuts the access of one recipient for this user and refuses the requests made from it; `false` if already cut or unknown. */
export const revokeRecipient = async (manager: EntityManager, id: string, by: string) => {
  const found = await manager.findOne(ShareRecipient, {
    select: { linkId: true },
    where: { id, revokedAt: IsNull() },
  })
  if (!found) return false
  // The share is locked as by a new request, which then sees the access cut.
  await lockLink(manager, found.linkId)
  const { affected } = await manager.update(
    ShareRecipient,
    { id, revokedAt: IsNull() },
    { revokedAt: new Date() },
  )
  if (affected !== 1) return false
  await refuseWaiting(manager, [id], by)
  return true
}

/** Share locked against another write, `null` when unknown. */
export const lockLink = (manager: EntityManager, id: string): Promise<ShareLink | null> =>
  manager.findOne(ShareLink, { where: { id }, lock: { mode: 'pessimistic_write' } })

/** Cuts every share of these versions; those already revoked keep their date. */
export const revokeActiveShares = async (
  manager: EntityManager,
  versionIds: string[],
  by: string,
) => {
  if (versionIds.length === 0) return
  const linkIds = (
    await manager.find(ShareLink, { select: { id: true }, where: { versionId: In(versionIds) } })
  ).map((link) => link.id)
  await revokeShares(manager, linkIds, by)
}

/** Revokes the active shares of every version of a consultant. */
export const revokeConsultantShares = async (
  manager: EntityManager,
  consultantId: string,
  by: string,
) => {
  const versions = await manager.find(CvVersion, { select: { id: true }, where: { consultantId } })
  await revokeActiveShares(
    manager,
    versions.map((version) => version.id),
    by,
  )
}
