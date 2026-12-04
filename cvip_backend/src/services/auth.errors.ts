/** Business errors of the accounts, the authentication and the access control (independent of HTTP). */

/** Wrong e-mail or password, disabled or temporarily locked account (the response does not tell them apart). */
export class InvalidCredentialsError extends Error {}

/** The temporary password has expired: an HR or an administrator must reset it. */
export class TemporaryPasswordExpiredError extends Error {}

/** No session token in the request. */
export class AuthRequiredError extends Error {}

/** Missing, invalid or expired session, or session ended (password changed, account disabled). */
export class InvalidSessionError extends Error {}

/** The user must change the temporary password before anything else. */
export class PasswordChangeRequiredError extends Error {}

/** The current password entered is wrong. */
export class InvalidCurrentPasswordError extends Error {}

/** The new password does not follow the policy, or repeats the current one. */
export class WeakPasswordError extends Error {
  constructor(
    readonly reasons: string[],
    message = `Le mot de passe doit contenir ${reasons.join(' et ')}.`,
  ) {
    super(message)
  }
}

/** A state-changing request sent by another site, which the session cookie must not authorize. */
export class CrossSiteRequestError extends Error {}

/** The role of the user does not allow the action, or the resource belongs to someone else. */
export class ForbiddenError extends Error {}

/** No account with this identifier. */
export class UserNotFoundError extends Error {}

/** An account already uses this e-mail. */
export class UserDuplicateError extends Error {}

/** The first administrator account already exists. */
export class AdministratorExistsError extends Error {}

/** The roles requested for an account are not consistent with its consultant record. */
export class InvalidRolesError extends Error {}
