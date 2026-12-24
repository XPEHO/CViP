/** Media query followed from the script, for what the interface places differently from one width to another. */
import { onScopeDispose, ref } from 'vue'
import type { Ref } from 'vue'

/** Whether the media query matches, kept up to date while the caller lives. */
export function useMediaQuery(query: string): Ref<boolean> {
  const media = globalThis.matchMedia?.(query)
  const matches = ref(media?.matches ?? false)
  /** Follows a change of the answer. */
  const follow = (event: MediaQueryListEvent) => {
    matches.value = event.matches
  }
  // Absent from the stand-ins of `matchMedia` outside a browser.
  media?.addEventListener?.('change', follow)
  onScopeDispose(() => media?.removeEventListener?.('change', follow))
  return matches
}
