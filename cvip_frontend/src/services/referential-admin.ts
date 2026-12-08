/** Pure helpers of the referential administration screens: table rows, synonyms, search and wording. */
import type { ReferentialItem } from '@/api/referentials/referential.api'
import { foldText } from '@/services/text'

/** Cell of a referential table; a muted cell shows a placeholder for an empty value. */
export interface ReferentialCell {
  text: string
  muted?: boolean
}

/** Row of a referential table: a canonical item, its own columns and the names merged into it. */
export interface ReferentialRow {
  id: string
  name: string
  /** Second line under the name (kind of a skill, rank of a level). */
  detail?: string
  cells: ReferentialCell[]
  /** Names merged into the item; absent for a referential without duplicates. */
  synonyms?: string[]
  active: boolean
}

/** Grammatical gender of the items of a referential (« une compétence », « un secteur »). */
export type ReferentialGender = 'feminine' | 'masculine'

/** Cell of an optional value: the value, or a muted placeholder when it is empty. */
export function optionalCell(value: string | null, placeholder = 'Aucun'): ReferentialCell {
  return value ? { text: value } : { text: placeholder, muted: true }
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

/** Filter of the rows whose name, detail, filled cells or a synonym contains the query (case and accents ignored). */
export function rowFilter(query: string): (row: ReferentialRow) => boolean {
  const needle = foldText(query.trim())
  if (!needle) return () => true
  return (row) =>
    [
      row.name,
      row.detail ?? '',
      ...row.cells.filter((cell) => !cell.muted).map((cell) => cell.text),
      ...(row.synonyms ?? []),
    ].some((text) => foldText(text).includes(needle))
}

/** Filled values without duplicates, in alphabetical order (categories, organizations). */
export function distinctValues(values: readonly (string | null)[]): string[] {
  const filled = values.filter((value): value is string => Boolean(value))
  return [...new Set(filled)].sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Suggestions of a combobox among known values: those containing the query (case and accents ignored). */
export function suggestFrom(values: () => readonly string[]): (query: string) => Promise<string[]> {
  return (query) => {
    const needle = foldText(query)
    return Promise.resolve(values().filter((value) => foldText(value).includes(needle)))
  }
}

/** Messages of the actions on the items of a referential, agreed with their gender. */
export function referentialMessages(gender: ReferentialGender) {
  const feminine = gender === 'feminine'
  const e = feminine ? 'e' : ''
  return {
    created: (name: string) => `« ${name} » est ajouté${e} au référentiel.`,
    saved: (name: string) => `« ${name} » est enregistré${e}.`,
    disabled: (name: string) =>
      `« ${name} » est désactivé${e} : ${feminine ? 'elle' : 'il'} n’est plus proposé${e} à la saisie des CV.`,
    enabled: (name: string) => `« ${name} » est réactivé${e}.`,
    merged: (source: string, target: string) =>
      `« ${source} » est fusionné${e} dans « ${target} ».`,
    status: (active: boolean) => {
      if (!active) return `Désactivé${e}`
      return feminine ? 'Active' : 'Actif'
    },
  }
}
