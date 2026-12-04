/** Limit of the password attempts, shared by the accounts and the shared links. */
import type { AttemptPolicy } from '../repositories/attempts.ts'

/** Failures allowed from one client address, within `LOCK_DURATION_MS`, before a temporary lock. */
export const MAX_FAILED_ATTEMPTS = 5
/** Duration of the lock, and window in which the failures add up. */
export const LOCK_DURATION_MS = 15 * 60 * 1000
/** How long the counter of an address is kept after its last attempt. */
const ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000

/** Lock rule applied to an attempt made at `now`. */
export const attemptPolicy = (now: Date): AttemptPolicy => ({
  now,
  max: MAX_FAILED_ATTEMPTS,
  windowStart: new Date(now.getTime() - LOCK_DURATION_MS),
  lockedUntil: new Date(now.getTime() + LOCK_DURATION_MS),
  forgetBefore: new Date(now.getTime() - ATTEMPT_RETENTION_MS),
})
