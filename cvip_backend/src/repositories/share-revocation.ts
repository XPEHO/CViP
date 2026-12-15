/** Revocation of the shares of versions, shared by the repositories that must cut the links in their own transaction. */
import type { EntityManager } from 'typeorm'
import { In, IsNull } from 'typeorm'
import { CvVersion } from '../entities/CvVersion.ts'
import { ShareLink, ShareRecipient } from '../entities/Share.ts'

/** Revokes the shares and recipients of these versions that are still active; those already revoked keep their date. */
export const revokeActiveShares = async (manager: EntityManager, versionIds: string[]) => {
  if (versionIds.length === 0) return
  const linkIds = (
    await manager.find(ShareLink, { select: { id: true }, where: { versionId: In(versionIds) } })
  ).map((link) => link.id)
  if (linkIds.length === 0) return
  const at = new Date()
  await manager.update(ShareLink, { id: In(linkIds), revokedAt: IsNull() }, { revokedAt: at })
  await manager.update(
    ShareRecipient,
    { linkId: In(linkIds), revokedAt: IsNull() },
    { revokedAt: at },
  )
}

/** Revokes the active shares of every version of a consultant. */
export const revokeConsultantShares = async (manager: EntityManager, consultantId: string) => {
  const versions = await manager.find(CvVersion, { select: { id: true }, where: { consultantId } })
  await revokeActiveShares(
    manager,
    versions.map((version) => version.id),
  )
}
