/** Checks refusing a write on a version, run by the services and again by the repositories under the lock. */
import type { CvVersion } from '../entities/CvVersion.ts'
import type { ConsultantGuard, VersionGuard } from '../repositories/version-lock.ts'
import { ConsultantInactiveError, VersionLockedError } from './cv.errors.ts'

/** Check on the stored version alone, run first by the service and again by the repository under the lock. */
export type StoredGuard = (stored: CvVersion) => void

/** Refuses the sharing of an archived version. */
export const refuseArchived: StoredGuard = (stored) => {
  if (stored.status === 'archived') throw new VersionLockedError()
}

/** Refuses any write on the versions of a deactivated consultant; also run by the repository under the lock of the consultant. */
export const refuseInactive: ConsultantGuard = (consultant) => {
  if (!consultant.active) throw new ConsultantInactiveError()
}

/** Adds the refusal of a deactivated consultant to a guard of the version, ahead of it. */
export const withActiveConsultant =
  (guard: StoredGuard): VersionGuard =>
  (stored, consultant) => {
    refuseInactive(consultant)
    guard(stored)
  }
