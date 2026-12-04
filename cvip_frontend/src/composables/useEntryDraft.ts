/** Draft of the entry panel of a page, guarded so that leaving the page does not lose what was typed. */
import { ref } from 'vue'
import type { Ref } from 'vue'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'

/** Panel draft, `reset` putting a value in it as its unchanged state; `guard` asks before leaving once it has changed. */
export function useEntryDraft<T>(empty: () => T) {
  // The cast keeps `T` as given: `ref` would unwrap nested refs in its type, which a plain draft has none of.
  const draft = ref(empty()) as Ref<T>
  let baseline = JSON.stringify(draft.value)

  /** Puts a value in the panel, blank by default, as the state that needs no confirmation to leave. */
  function reset(value: T = empty()): void {
    draft.value = value
    baseline = JSON.stringify(value)
  }

  const guard = useUnsavedChanges(() => JSON.stringify(draft.value) !== baseline)
  return { draft, reset, guard }
}
