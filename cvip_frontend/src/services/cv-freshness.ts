/** Pure helpers telling how recently a CV was updated. */

/** Number of months without update after which a CV is flagged "to update" (to be confirmed with the business). */
export const STALE_AFTER_MONTHS = 6

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole calendar months elapsed between two dates (a month counts once the same day-of-month is reached). */
function monthsBetween(from: Date, to: Date): number {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
  if (to.getDate() < from.getDate()) months -= 1
  return Math.max(months, 0)
}

/** French label of the age of a date: "Aujourd’hui", "Il y a 9 jours", "Il y a 4 mois". */
export function ageLabel(date: string, now: Date): string {
  const from = new Date(date)
  const months = monthsBetween(from, now)
  if (months >= 1) return `Il y a ${months} mois`
  const days = Math.floor((now.getTime() - from.getTime()) / DAY_MS)
  if (days < 1) return 'Aujourd’hui'
  return `Il y a ${days} ${days === 1 ? 'jour' : 'jours'}`
}

/** Most recent of the dates at which a CV was changed or declared still accurate. */
export function freshestDate(updatedAt: string, confirmedAt: string | null): string {
  return confirmedAt !== null && Date.parse(confirmedAt) > Date.parse(updatedAt)
    ? confirmedAt
    : updatedAt
}

/** Whether the date is at least `months` months old. */
export function isStale(date: string, now: Date, months: number = STALE_AFTER_MONTHS): boolean {
  return monthsBetween(new Date(date), now) >= months
}

/** What happened last to a CV and how long ago: "Mis à jour il y a 9 jours", "Confirmé à jour aujourd’hui". */
export function freshnessText(
  updatedAt: string,
  confirmedAt: string | null,
  now: Date,
  /** Words for a change, as the screen says them. */
  updated = 'Mis à jour',
): string {
  const date = freshestDate(updatedAt, confirmedAt)
  const age = ageLabel(date, now)
  const event = date === updatedAt ? updated : 'Confirmé à jour'
  return `${event} ${age.charAt(0).toLowerCase()}${age.slice(1)}`
}
