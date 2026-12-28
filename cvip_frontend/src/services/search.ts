/** Groups of the search: what matches the words typed, a few lines per kind. */
import { foldText } from './text'

/** Line of the search before it is filtered. */
export interface SearchEntry {
  key: string
  title: string
  detail?: string
}

/** Entries of one kind under their heading. */
export interface SearchGroup<T extends SearchEntry> {
  title: string
  entries: T[]
}

/** Most lines of a group before anything is typed, and once something is. */
const SHOWN = 3
const FOUND = 5

/** Groups reduced to what holds the query, accents and case aside; a group left empty is dropped. */
export function searchGroups<T extends SearchEntry>(
  groups: readonly SearchGroup<T>[],
  query: string,
): SearchGroup<T>[] {
  const wanted = foldText(query.trim())
  return groups.flatMap(({ title, entries }) => {
    const found = wanted
      ? entries.filter((entry) => foldText(`${entry.title} ${entry.detail ?? ''}`).includes(wanted))
      : entries
    const shown = found.slice(0, wanted ? FOUND : SHOWN)
    return shown.length ? [{ title, entries: shown }] : []
  })
}
