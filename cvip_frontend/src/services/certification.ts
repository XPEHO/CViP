/** Expiry of the certifications, compared on `YYYY-MM-DD` dates. */
import { localDate } from '@/utils/date'

/** Days before its expiry from which a certification is said to expire soon. */
export const EXPIRING_SOON_DAYS = 90

/** Whether a certification has expired: its expiry date is before today, never if it has none. */
export function isExpired(expiresOn: string | null, today: string): boolean {
  return expiresOn !== null && expiresOn < today
}

/** Whether a certification expires before it was obtained (same day allowed; unknown dates are not checked). */
export function expiresBeforeObtained(certification: {
  obtained_on: string | null
  expires_on: string | null
}): boolean {
  const { obtained_on: obtained, expires_on: expires } = certification
  return obtained !== null && expires !== null && expires < obtained
}

/** Calendar date `days` days after a `YYYY-MM-DD` date. */
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  return localDate(new Date(year, month - 1, day + days))
}

/** Whether a certification still valid today expires within `days` days. */
export function isExpiringSoon(
  expiresOn: string | null,
  today: string,
  days = EXPIRING_SOON_DAYS,
): boolean {
  return expiresOn !== null && expiresOn >= today && expiresOn <= addDays(today, days)
}

/** `YYYY-MM-DD` date shown as `DD/MM/YYYY`. */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

/** `YYYY-MM-DD` date shown as `MM/YYYY`. */
export function formatMonth(date: string): string {
  const [year, month] = date.split('-')
  return `${month}/${year}`
}
