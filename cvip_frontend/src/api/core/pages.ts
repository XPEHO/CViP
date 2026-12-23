/** Lists the server gives page after page. */

/** One page of a list, with the number of items matching the filters. */
export interface Page<T> {
  items: T[]
  total: number
}

/** Largest page the server accepts. */
const PAGE_SIZE = 200

/** Every item of a list, read page after page. */
export async function readAllPages<T>(
  readPage: (page: { limit: number; offset: number }) => Promise<Page<T>>,
): Promise<T[]> {
  const all: T[] = []
  for (;;) {
    const page = await readPage({ limit: PAGE_SIZE, offset: all.length })
    all.push(...page.items)
    // An empty page ends the reading even if items left the list meanwhile.
    if (page.items.length === 0 || all.length >= page.total) return all
  }
}
