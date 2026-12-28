/** State and actions of a referential tab: the items, the window that edits or merges one, and deactivation. */
import { computed, onMounted, shallowRef } from 'vue'
import type { ReferentialAdminApi, ReferentialItem } from '@/api/referentials/referential.api'
import { useActionStatus } from '@/composables/useActionStatus'
import { useToast } from '@/composables/useToast'
import { canonicalItems, changedValues, synonymsById } from '@/services/referential-admin'

/** Calls a referential list needs; `merge` only where two items can be merged. */
type ListApi<V> = {
  create: (values: V) => Promise<unknown>
  update: (id: string, values: Partial<V>) => Promise<unknown>
  merge?: (id: string, targetId: string) => Promise<unknown>
}

/** Loads a list of referential items on mounting and drives the windows that edit or merge one. */
export function useReferentialList<T extends { id: string }, V extends object>(
  api: ListApi<V> & { list: () => Promise<T[]> },
) {
  const { status, pending, refusal, attempt } = useActionStatus()
  const toast = useToast()
  const items = shallowRef<T[]>([])
  /** Whether the list was read once. */
  const loaded = shallowRef(false)
  /** Item being edited in the window, `item` absent for a new one; `null` while it is closed. */
  const editing = shallowRef<{ item: T | null } | null>(null)
  const merging = shallowRef<T | null>(null)

  /** Reloads the list. */
  async function load(): Promise<void> {
    items.value = await api.list()
    loaded.value = true
  }

  /** Runs a write then reloads the list; after a failure the list is reloaded too, quietly, as it may have changed. */
  async function write(action: () => Promise<unknown>, done?: string, undo?: () => unknown) {
    // A second click while a write runs would send it twice (a creation then fails as a duplicate).
    if (pending.value) return false
    toast.dismiss()
    const written = await attempt(async () => {
      await action()
      await load()
    })
    if (!written) await load().catch(() => undefined)
    else if (done) toast.show(done, undo)
    return written
  }

  /** Item of the list with this id. */
  const find = (id: string): T | undefined => items.value.find((item) => item.id === id)

  /** Forgets the refusal of a previous window. */
  const clear = () => {
    status.value = null
  }

  /** Opens the window on an item, or on a new one. */
  function edit(id: string | null): void {
    clear()
    editing.value = { item: id === null ? null : (find(id) ?? null) }
  }

  /** Creates the item of the window, or saves what was changed in it, so that a colleague's change of another field stays. */
  async function save(values: V): Promise<void> {
    const item = editing.value?.item
    const changed = changedValues(item, values)
    if (item && Object.keys(changed).length === 0) {
      editing.value = null
      return
    }
    const saved = await write(
      () => (item ? api.update(item.id, changed) : api.create(values)),
      'Enregistré',
    )
    if (saved) editing.value = null
  }

  /** Opens the merge window on a duplicate. */
  function startMerge(id: string): void {
    clear()
    merging.value = find(id) ?? null
  }

  /** Merges the duplicate of the window into the target. */
  async function merge(targetId: string): Promise<void> {
    const source = merging.value
    const mergeCall = api.merge
    if (!source || !mergeCall) return
    if (await write(() => mergeCall(source.id, targetId), 'Fusion faite')) merging.value = null
  }

  onMounted(() => attempt(load))

  return {
    status,
    refusal,
    pending,
    items,
    loaded,
    editing,
    merging,
    write,
    find,
    clear,
    edit,
    save,
    startMerge,
    merge,
  }
}

/** Referential whose items can be disabled: the list, its synonyms and the window that confirms a deactivation. */
export function useReferentialAdmin<T extends ReferentialItem, V extends object>(
  api: ReferentialAdminApi<T, V>,
  { nameOf }: { nameOf: (item: T) => string },
) {
  const list = useReferentialList<T, V>(api)
  const { items, merging, write, find, clear } = list
  const disabling = shallowRef<T | null>(null)

  const canonical = computed(() => canonicalItems(items.value))
  const synonyms = computed(() => synonymsById(items.value, nameOf))
  /** Active items that can receive the duplicate being merged, by their name. */
  const mergeTargets = computed(() =>
    canonical.value
      .filter((item) => item.active && item.id !== merging.value?.id)
      .map((item) => ({ id: item.id, name: nameOf(item) })),
  )

  /** Enables an item again, or asks before disabling it. */
  async function toggle(id: string): Promise<void> {
    const item = find(id)
    if (!item) return
    clear()
    if (item.active) {
      disabling.value = item
      return
    }
    await write(
      () => api.update(item.id, { active: true }),
      `« ${nameOf(item)} » revient dans les listes`,
    )
  }

  /** Disables the item confirmed: it is no longer offered when typing a CV. */
  async function disable(): Promise<void> {
    const item = disabling.value
    if (!item) return
    const done = await write(
      () => api.update(item.id, { active: false }),
      `« ${nameOf(item)} » n’apparaît plus dans les listes. Les CV déjà remplis ne changent pas.`,
      () => write(() => api.update(item.id, { active: true })),
    )
    if (done) disabling.value = null
  }

  return { ...list, canonical, synonyms, disabling, mergeTargets, toggle, disable }
}
