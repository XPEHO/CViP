/** State and actions of a referential administration tab: list, edition, deactivation and merge, with their status message. */
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import type { ReferentialAdminApi, ReferentialItem } from '@/api/referentials/referential.api'
import { useActionStatus } from '@/composables/useActionStatus'
import { canonicalItems, referentialMessages, synonymsById } from '@/services/referential-admin'
import type { ReferentialGender } from '@/services/referential-admin'

/** Item opened in a panel, and the button that opened it (the focus goes back to it on closing). */
interface Opened<T> {
  item: T
  opener: HTMLElement | null
}

/** Button that triggered an event. */
const openerOf = (event: Event): HTMLElement | null =>
  event.currentTarget instanceof HTMLElement ? event.currentTarget : null

/** Loads a referential on mounting and drives its edition panel (`formTitle` gets the focus) and merge panel. */
export function useReferentialAdmin<T extends ReferentialItem, V>(
  api: ReferentialAdminApi<T, V>,
  { nameOf, gender }: { nameOf: (item: T) => string; gender: ReferentialGender },
) {
  const { status, pending, attempt } = useActionStatus()
  const messages = referentialMessages(gender)
  const items = shallowRef<T[]>([])
  const editing = shallowRef<Opened<T> | null>(null)
  const merging = shallowRef<Opened<T> | null>(null)
  const formTitle = ref<HTMLElement | null>(null)

  const canonical = computed(() => canonicalItems(items.value))
  const synonyms = computed(() => synonymsById(items.value, nameOf))
  /** Active items that can receive the duplicate being merged, by their name. */
  const mergeTargets = computed(() =>
    canonical.value
      .filter((item) => item.active && item.id !== merging.value?.item.id)
      .map((item) => ({ id: item.id, name: nameOf(item) })),
  )

  /** Reloads the referential. */
  async function load(): Promise<void> {
    items.value = await api.list()
  }

  /** Runs a write then reloads the list; after a failure the list is reloaded too, quietly, as it may have changed. */
  async function write(action: () => Promise<unknown>, success: string): Promise<boolean> {
    // A second click while a write runs would send it twice (a creation then fails as a duplicate).
    if (pending.value) return false
    const done = await attempt(async () => {
      await action()
      await load()
    }, success)
    if (!done) await load().catch(() => undefined)
    return done
  }

  /** Item of the referential with this id. */
  const find = (id: string): T | undefined => items.value.find((item) => item.id === id)

  /** Opens the edition panel on an item and moves the focus to its title. */
  async function startEdit(id: string, event: Event): Promise<void> {
    const item = find(id)
    if (!item) return
    merging.value = null
    editing.value = { item, opener: openerOf(event) }
    await nextTick()
    formTitle.value?.focus()
  }

  /** Closes the edition panel, the focus back on the button that opened it. */
  function closeEditor(): void {
    const opener = editing.value?.opener
    editing.value = null
    opener?.focus()
  }

  /** Creates an item, or saves the one being edited; `name` is the name it now has. Returns whether it succeeded. */
  async function save(values: V, name: string): Promise<boolean> {
    const current = editing.value
    const saved = await write(
      () => (current ? api.update(current.item.id, values) : api.create(values)),
      current ? messages.saved(name) : messages.created(name),
    )
    if (saved && current) closeEditor()
    return saved
  }

  /** Disables an item (no longer offered when typing a CV) or enables it again. */
  async function toggle(id: string): Promise<void> {
    const item = find(id)
    if (!item) return
    const name = nameOf(item)
    await write(
      () => api.update(item.id, { active: !item.active }),
      item.active ? messages.disabled(name) : messages.enabled(name),
    )
  }

  /** Opens the merge panel on a duplicate (the panel takes the focus itself). */
  function startMerge(id: string, event: Event): void {
    const item = find(id)
    if (!item) return
    editing.value = null
    merging.value = { item, opener: openerOf(event) }
  }

  /** Closes the merge panel, the focus back on the button that opened it, or on the form title once that row is gone (merged). */
  async function closeMerge(): Promise<void> {
    const opener = merging.value?.opener
    merging.value = null
    await nextTick()
    if (opener?.isConnected) opener.focus()
    else formTitle.value?.focus()
  }

  /** Merges the duplicate being merged into the target. */
  async function merge(targetId: string): Promise<void> {
    const source = merging.value?.item
    const target = find(targetId)
    const mergeCall = api.merge
    if (!source || !target || !mergeCall) return
    const merged = await write(
      () => mergeCall(source.id, target.id),
      messages.merged(nameOf(source), nameOf(target)),
    )
    if (merged) await closeMerge()
  }

  onMounted(() => attempt(load))

  return {
    status,
    /** Whether duplicates can be merged: the API offers the merge. */
    mergeable: Boolean(api.merge),
    canonical,
    synonyms,
    editing,
    merging,
    mergeTargets,
    formTitle,
    statusLabel: messages.status,
    startEdit,
    closeEditor,
    save,
    toggle,
    startMerge,
    closeMerge,
    merge,
  }
}
