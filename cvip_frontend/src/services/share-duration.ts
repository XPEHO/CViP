/** How long a share stays open: the choices offered, and the date a longer access would reach. */

/** Days offered when an access is given or extended. */
export const SHARE_DURATIONS = [7, 15, 30] as const

/** Longest time a share may stay open, in days from now. */
export const MAX_SHARE_DAYS = 90

const DAY_MS = 24 * 60 * 60 * 1000

/** Same time of day, this number of days later. */
export function addDays(instant: string, days: number): Date {
  const date = new Date(instant)
  date.setDate(date.getDate() + days)
  return date
}

/** Most days an access ending then can still be extended by; 0 when it already lasts as long as allowed. */
export function longestExtension(expiresAt: string, now: Date): number {
  const limit = now.getTime() + MAX_SHARE_DAYS * DAY_MS
  let days = Math.max(0, Math.ceil((limit - Date.parse(expiresAt)) / DAY_MS))
  // A change of clock in between makes a day longer or shorter.
  while (days > 0 && addDays(expiresAt, days).getTime() > limit) days -= 1
  return days
}
