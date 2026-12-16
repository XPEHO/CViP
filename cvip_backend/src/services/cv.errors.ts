/** Business errors of the CVs, versions and shares (independent of HTTP). */

/** No consultant with this identifier, or no master CV for them. */
export class ConsultantNotFoundError extends Error {}

/** A sector of the CV does not exist in the referential. */
export class UnknownSectorError extends Error {
  constructor(readonly sector: string) {
    super(`Secteur inconnu : ${sector}`)
  }
}

/** The master CV changed since the caller read it. */
export class CvConflictError extends Error {}

/** No version with this identifier. */
export class VersionNotFoundError extends Error {}

/** The version was sent or archived: its content stays what the client received, a duplicate takes the changes. */
export class VersionLockedError extends Error {}

/** The consultant was deactivated: their versions are still readable, but no longer written or shared. */
export class ConsultantInactiveError extends Error {}

/** No share with this identifier. */
export class ShareNotFoundError extends Error {}

/** No share recipient with this identifier. */
export class ShareRecipientNotFoundError extends Error {}
