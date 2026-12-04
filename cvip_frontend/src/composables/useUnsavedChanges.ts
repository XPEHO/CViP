/** Guard of a form with unsaved changes: asks before leaving the page, and before closing the tab. */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useSessionStore } from '@/stores/session'

/** Guard of a page whose changes are lost when leaving it: `asking` opens the confirmation dialog, `stay` or `leave` answers it. */
export function useUnsavedChanges(isDirty: () => boolean) {
  const session = useSessionStore()
  const asking = ref(false)
  let answer: ((leave: boolean) => void) | null = null

  /** Answers the pending question and closes the dialog. */
  function settle(leave: boolean): void {
    asking.value = false
    answer?.(leave)
    answer = null
  }

  onBeforeRouteLeave(() => {
    // The session has ended (logout or expiry): staying would leave a form that can no longer be saved.
    if (!session.user || !isDirty()) return true
    asking.value = true
    return new Promise<boolean>((resolve) => (answer = resolve))
  })

  /** Asks the browser to confirm closing or reloading the tab; it shows its own message. */
  function onBeforeUnload(event: BeforeUnloadEvent): void {
    if (isDirty()) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

  return { asking, stay: () => settle(false), leave: () => settle(true) }
}
