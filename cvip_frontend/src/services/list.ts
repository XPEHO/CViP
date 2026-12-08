/** Pure helpers on the ordered lists of a CV (entries, sections). */

/** Copy of the list with the item at `index` moved by `delta` positions; unchanged at the edges. */
export function moveItem<T>(items: readonly T[], index: number, delta: number): T[] {
  const target = index + delta
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items]
  const copy = [...items]
  const [item] = copy.splice(index, 1) as [T]
  copy.splice(target, 0, item)
  return copy
}

/** Copy of `list` with `item` put at `index`, or appended when `index` is `null`. */
export function putAt<T>(list: readonly T[], item: T, index: number | null): T[] {
  return index === null ? [...list, item] : list.map((current, i) => (i === index ? item : current))
}

/** Copy of `list` without the item at `index`. */
export function removeAt<T>(list: readonly T[], index: number): T[] {
  return list.filter((_, i) => i !== index)
}

/** Copy of `list` with `item` removed if present, appended otherwise. */
export function toggleItem<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((current) => current !== item) : [...list, item]
}

/** Words of a comma-separated entry, trimmed and without empty values. */
export function splitList(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}
