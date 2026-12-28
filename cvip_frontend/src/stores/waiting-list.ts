/** Things waiting for a decision of the signed-in user, listed on a page and counted in the menu. */
import { ref } from 'vue'
import type { Ref } from 'vue'

/** List read with `read`, for a store: its items, its reading, and forgetting them. */
export function useWaitingList<T>(read: () => Promise<T[]>) {
  // Not `ref<T[]>([])`: Vue cannot tell that a generic type is already unwrapped.
  const items = ref([]) as Ref<T[]>
  /** Number of the latest reading: a slower answer to an earlier one must not bring back an item decided since. */
  let latest = 0

  /** Reads the items; a failure is left to the caller. */
  async function load(): Promise<void> {
    const ticket = ++latest
    const list = await read()
    if (ticket === latest) items.value = list
  }

  /** Forgets the items, when the user leaves. */
  function clear(): void {
    latest += 1
    items.value = []
  }

  return { items, load, clear }
}
