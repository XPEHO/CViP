/** Values of form fields where an empty field means "not given" (`null`). */

/** Text of the field, `null` when empty. */
export function textOrNull(event: Event): string | null {
  return (event.target as HTMLInputElement).value || null
}

/** Number of the field, `null` when empty. */
export function numberOrNull(event: Event): number | null {
  const { value } = event.target as HTMLInputElement
  return value === '' ? null : Number(value)
}

/** Trimmed text, `null` when blank. */
export function blankToNull(value: string): string | null {
  return value.trim() || null
}
