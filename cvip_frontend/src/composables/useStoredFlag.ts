/** On/off preference of the interface, kept by the browser from one visit to the next. */
import { ref, watch } from 'vue'
import type { Ref } from 'vue'

/** Reactive flag stored under a key; it lives in memory only when the browser refuses the storage. */
export function useStoredFlag(key: string, initial = false): Ref<boolean> {
  const flag = ref(read(key) ?? initial)
  watch(flag, (value) => {
    try {
      localStorage.setItem(key, String(value))
    } catch {
      // Private browsing or full storage: the preference is lost at the next visit, nothing else.
    }
  })
  return flag
}

/** Stored value of a flag, `null` when there is none. */
function read(key: string): boolean | null {
  try {
    const value = localStorage.getItem(key)
    return value === null ? null : value === 'true'
  } catch {
    return null
  }
}
