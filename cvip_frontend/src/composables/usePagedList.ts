/** List read page after page from the server: search with the filters of the screen, then the next pages. */
import { computed, nextTick, ref } from 'vue'
import type { Ref } from 'vue'
import type { Page } from '@/api/core/pages'
import type { useActionStatus } from './useActionStatus'

/** Items loaded so far and the actions that load them; `activeFilters` gives the filters set on the screen. */
export function usePagedList<T, F extends object>(
  fetchPage: (filters: F & { offset?: number }) => Promise<Page<T>>,
  activeFilters: () => F,
  attempt: ReturnType<typeof useActionStatus>['attempt'],
  /** Selector of the link of each item, one per item. */
  itemLink = 'tbody a',
) {
  // The cast keeps `T` as given: `ref` would unwrap nested refs in its type, which API items have none of.
  const items = ref([]) as Ref<T[]>
  const total = ref(0)
  const hasMore = computed(() => items.value.length < total.value)
  /** Element holding the list, to be set on it as a template ref: `loadMore` moves the focus in it. */
  const table = ref<HTMLElement | null>(null)

  /** Number of the latest search: a slower answer to an earlier one must not replace the list. */
  let latestSearch = 0
  /** Filters of the latest search, which the next pages keep reading with. */
  let applied = activeFilters()

  /**
   * Reads the page that follows `previous`, and the next ones until `atLeast` items if given, then shows them all at
   * once, unless a newer search has started meanwhile.
   */
  async function read(previous: T[], atLeast = 0): Promise<void> {
    const ticket = latestSearch
    let list = previous
    let page: Page<T>
    do {
      const offset = list.length
      page = await fetchPage(offset ? { ...applied, offset } : applied)
      if (ticket !== latestSearch) return
      list = [...list, ...page.items]
    } while (page.items.length > 0 && list.length < Math.min(atLeast, page.total))
    items.value = list
    total.value = page.total
  }

  /** Loads the first page of the items matching the filters; a failure is left to the caller. */
  function load(): Promise<void> {
    latestSearch += 1
    applied = activeFilters()
    return read([])
  }

  /** Reads the pages already shown again, after a change of an item; a failure is left to the caller. */
  function reload(): Promise<void> {
    latestSearch += 1
    return read([], items.value.length)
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
    table.value?.querySelectorAll<HTMLAnchorElement>(itemLink)[loaded]?.focus()
  }

  return { items, total, hasMore, table, load, reload, search, loadMore }
}
