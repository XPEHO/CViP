/** Sentences read by screen readers only, for a change the eye sees by itself (a row that moved). */
import { ref } from 'vue'

/** Last sentence; its number makes a repeated sentence a new one, hence read again. */
const announcement = ref({ id: 0, text: '' })

/** The announcement, rendered once by the application, and the function that replaces it. */
export function useAnnouncer() {
  /** Has a sentence read. */
  function announce(text: string): void {
    announcement.value = { id: announcement.value.id + 1, text }
  }
  return { announcement, announce }
}
