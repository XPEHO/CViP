/** Business errors of the CVs, versions and shares (independent of HTTP). */

/** No consultant with this identifier, or no master CV for them. */
export class ConsultantNotFoundError extends Error {}

/** A sector of the CV does not exist in the referential. */
export class UnknownSectorError extends Error {
  constructor(readonly sector: string) {
    super(`Secteur inconnu : ${sector}`)
  }
}

/** A previous experience is saved without an end date, and was not already stored so. */
export class OpenPreviousExperienceError extends Error {}

/** The master CV changed since the caller read it. */
export class CvConflictError extends Error {}

/** No version with this identifier. */
export class VersionNotFoundError extends Error {}

/** The version was sent or archived: its content stays what the client received, a duplicate takes the changes. */
export class VersionLockedError extends Error {}

/** The client given to a version is unknown or archived. */
export class VersionInvalidReferenceError extends Error {}

/** The version is not archived: only an archived version is deleted. */
export class VersionNotArchivedError extends Error {}

/** A difference to take no longer exists: the master CV changed since the differences were read. */
export class VersionGapChangedError extends Error {}

/** The consultant was deactivated: their versions are still readable, but no longer written or shared. */
export class ConsultantInactiveError extends Error {}

/** No share with this identifier. */
export class ShareNotFoundError extends Error {}

/** No share recipient with this identifier. */
export class ShareRecipientNotFoundError extends Error {}

/** The share expired or was revoked: it is neither extended nor given to another recipient. */
export class ShareEndedError extends Error {}

/** The share would hold more active recipients than allowed. */
export class ShareFullError extends Error {}

/** The new end of a share is in the past, or too far. */
export class InvalidShareExpiryError extends Error {}

/** No access request with this identifier waits for a decision. */
export class AccessRequestNotFoundError extends Error {}
