/** Calendar dates as `YYYY-MM-DD` strings, and days of instants. */

/** Local calendar date as `YYYY-MM-DD` (not `toISOString`, which gives the UTC date). */
export function localDate(now: Date): string {
  /** Number on two digits. */
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** `YYYY-MM-DD` date shown as `DD/MM/YYYY`; not through `Date`, which could shift the day with the time zone. */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

/** `YYYY-MM-DD` date shown as `MM/YYYY`. */
export function formatMonth(date: string): string {
  const [year, month] = date.split('-')
  return `${month}/${year}`
}

/** Local day of an instant given by the server, shown as `DD/MM/YYYY`. */
export const formatDay = (instant: string): string => new Date(instant).toLocaleDateString('fr-FR')
