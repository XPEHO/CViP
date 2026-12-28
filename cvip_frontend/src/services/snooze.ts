/** Tasks a user put aside until tomorrow, kept by the browser: identifiers only, no name. */

/** Entry of the storage of an account. */
const keyOf = (userId: string): string => `cvip.snoozed.${userId}`

/** Day each task was put aside (`YYYY-MM-DD`), only those of `today`: the others are back. */
function read(userId: string, today: string): Record<string, string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '{}')
    if (typeof stored !== 'object' || stored === null) return {}
    return Object.fromEntries(
      Object.entries(stored).filter((entry): entry is [string, string] => entry[1] === today),
    )
  } catch {
    return {}
  }
}

/** Tasks put aside today. */
export const snoozedTasks = (userId: string, today: string): Set<string> =>
  new Set(Object.keys(read(userId, today)))

/** Puts a task aside until tomorrow. */
export function snooze(userId: string, id: string, today: string): void {
  localStorage.setItem(keyOf(userId), JSON.stringify({ ...read(userId, today), [id]: today }))
}

/** Brings back a task put aside. */
export function unsnooze(userId: string, id: string, today: string): void {
  const kept = Object.entries(read(userId, today)).filter(([task]) => task !== id)
  localStorage.setItem(keyOf(userId), JSON.stringify(Object.fromEntries(kept)))
}
