/** French wording helpers. */

/** Count followed by its noun, singular for 0 and 1 as in French: `1 an`, `3 ans`. */
export function countOf(count: number, singular: string, plural: string): string {
  return `${count} ${count > 1 ? plural : singular}`
}

/** Text folded for a comparison or a search: lower case, without accents. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('fr')
}
