/** List read page after page from the server: search with the filters of the screen, then the next pages. */
import { computed, nextTick, ref } from 'vue'
import type { Ref } from 'vue'
import type { useActionStatus } from './useActionStatus'

/** One page of a list, with the number of items matching the filters. */
interface Page<T> {
  items: T[]
  total: number
}

/** Items loaded so far and the actions that load them; `activeFilters` gives the filters set on the screen. */
export function usePagedList<T, F extends object>(
  fetchPage: (filters: F & { offset?: number }) => Promise<Page<T>>,
  activeFilters: () => F,
  attempt: ReturnType<typeof useActionStatus>['attempt'],
) {
  // The cast keeps `T` as given: `ref` would unwrap nested refs in its type, which API items have none of.
  const items = ref([]) as Ref<T[]>
  const total = ref(0)
  const hasMore = computed(() => items.value.length < total.value)
  /** Element holding the table, to be set on it as a template ref: `loadMore` moves the focus in it. */
  const table = ref<HTMLElement | null>(null)

  /** Number of the latest search: a slower answer to an earlier one must not replace the list. */
  let latestSearch = 0
  /** Filters of the latest search, which the next pages keep reading with. */
  let applied = activeFilters()

  /** Reads the page that follows `previous` and shows both, unless a newer search has started meanwhile. */
  async function read(previous: T[]): Promise<void> {
    const ticket = latestSearch
    const offset = previous.length
    const page = await fetchPage(offset ? { ...applied, offset } : applied)
    if (ticket !== latestSearch) return
    items.value = [...previous, ...page.items]
    total.value = page.total
  }

  /** Loads the first page of the items matching the filters; a failure is left to the caller. */
  function load(): Promise<void> {
    latestSearch += 1
    applied = activeFilters()
    return read([])
  }

  /** Loads the first page and shows a failure in the status of the screen. */
  async function search(): Promise<void> {
    await attempt(load)
  }

  /** Appends the next page to the list and moves the focus to its first link. */
  async function loadMore(): Promise<void> {
    const loaded = items.value.length
    if (!(await attempt(() => read(items.value)))) return
    await nextTick()
    table.value?.querySelectorAll<HTMLAnchorElement>('tbody a')[loaded]?.focus()
  }

  return { items, total, hasMore, table, load, search, loadMore }
}
