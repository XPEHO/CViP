/** Pure helpers of the referential administration screens: table rows, synonyms, search and wording. */
import type { ReferentialItem } from '@/api/referentials/referential.api'
import { foldText } from '@/services/text'

/** Row of a referential table: a canonical item, its own columns and the names merged into it. */
export interface ReferentialRow {
  id: string
  name: string
  /** Names merged into the item. */
  synonyms: string[]
  /** Its own columns; a `missing` one is flagged instead of left blank. */
  cells: { text: string; missing?: boolean }[]
  /** Consultants who have it on their CV. */
  consultants: number
  active: boolean
  /** Values of the filters it answers to. */
  flags: string[]
}

/** Items that are not merged duplicates, in the order of the API. */
export function canonicalItems<T extends ReferentialItem>(items: readonly T[]): T[] {
  return items.filter((item) => !item.merged_into_id)
}

/** Names of the duplicates merged into each canonical item, by its id. */
export function synonymsById<T extends ReferentialItem>(
  items: readonly T[],
  nameOf: (item: T) => string,
): Map<string, string[]> {
  const synonyms = new Map<string, string[]>()
  for (const item of items) {
    if (!item.merged_into_id) continue
    const names = synonyms.get(item.merged_into_id) ?? []
    names.push(nameOf(item))
    synonyms.set(item.merged_into_id, names)
  }
  return synonyms
}

/** Filter of the rows whose name, filled cells or a synonym contains the query (case and accents ignored) and which answer to the flag chosen. */
export function rowFilter(query: string, flag: string): (row: ReferentialRow) => boolean {
  const needle = foldText(query.trim())
  return (row) =>
    (!flag || row.flags.includes(flag)) &&
    (!needle ||
      [
        row.name,
        ...row.cells.filter((cell) => !cell.missing).map((cell) => cell.text),
        ...row.synonyms,
      ].some((text) => foldText(text).includes(needle)))
}

/** Filled values without duplicates, in alphabetical order (categories, organizations). */
export function distinctValues(values: readonly (string | null)[]): string[] {
  const filled = values.filter((value): value is string => Boolean(value))
  return [...new Set(filled)].sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Values that differ from those of the item, so that a save leaves the rest as a colleague may have set it. */
export const changedValues = <V extends object>(item: object | null | undefined, values: V) =>
  Object.fromEntries(
    Object.entries(values).filter(
      ([key, value]) => (item as Record<string, unknown> | null | undefined)?.[key] !== value,
    ),
  ) as Partial<V>
