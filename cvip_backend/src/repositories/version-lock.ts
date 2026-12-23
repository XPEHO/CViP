/** Lock on a version and its consultant, first step of every write on a version or on its shares. */
import { CV_DOCUMENT_FORMAT } from 'cvip_cv_render/document'
import type { EntityManager } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import { CvVersion } from '../entities/CvVersion.ts'

/** State of the consultant of a version, read under a shared lock on their row. */
export type ConsultantState = Pick<Consultant, 'active'>

/** Check run on the consultant of a write while their row is locked; it throws to refuse the write. */
export type ConsultantGuard = (consultant: ConsultantState) => void

/** Check run on the stored version and its consultant while their rows are locked by a write; it throws to refuse the write. */
export type VersionGuard = (stored: CvVersion, consultant: ConsultantState) => void

/** The version, refused when it is stored in a format this code does not read (never rendered half-understood). */
export const inCurrentFormat = <T extends Pick<CvVersion, 'id' | 'documentFormat'>>(
  version: T,
): T => {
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
export const lockConsultant = async (
  manager: EntityManager,
  id: string,
): Promise<ConsultantState> =>
  manager.findOneOrFail(Consultant, {
    select: { id: true, active: true },
    where: { id },
    lock: { mode: 'pessimistic_read' },
  })

/**
 * Version locked against another write, after its guard has run on it and on its consultant, or `null` when it
 * does not exist: the first step of every write on a stored version.
 */
export const lockVersion = async (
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
