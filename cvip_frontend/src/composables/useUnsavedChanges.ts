/** Guard of a form with unsaved changes: asks before leaving the page, and before closing the tab. */
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useSessionStore } from '@/stores/session'

/** Guard of a page whose changes are lost when leaving it: `asking` opens the confirmation dialog, `stay`, `leave` or `saveAndLeave` answers it. */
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

  /** Whether the page may be left, asked when it has unsaved changes. */
  function mayLeave(): true | Promise<boolean> {
    // The session has ended (logout or expiry): staying would leave a form that can no longer be saved.
    if (!session.user || !isDirty()) return true
    asking.value = true
    return new Promise<boolean>((resolve) => (answer = resolve))
  }
  onBeforeRouteLeave(mayLeave)
  // The same page for another record; a change of the query alone stays on it.
  onBeforeRouteUpdate((to, from) => to.path === from.path || mayLeave())

  /** Asks the browser to confirm closing or reloading the tab; it shows its own message. */
  function onBeforeUnload(event: BeforeUnloadEvent): void {
    if (isDirty()) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

  /** Saves, then leaves; stays when the save is refused or when a field of the form is to be corrected. */
  async function saveAndLeave(
    save: () => Promise<boolean>,
    form: HTMLFormElement | null,
  ): Promise<void> {
    if (form && !form.checkValidity()) {
      settle(false)
      // Behind an open dialog, the page could not show nor focus the field.
      await nextTick()
      form.reportValidity()
      return
    }
    // The dialog stays open meanwhile: what would be typed during the save would be lost.
    settle(await save())
  }

  return { asking, stay: () => settle(false), leave: () => settle(true), saveAndLeave }
}
