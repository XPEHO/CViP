/** Short message at the bottom of the screen after an action, with « Annuler » when the action can be undone. */
import { ref } from 'vue'

/** Message shown at the bottom of the screen. */
export interface Toast {
  id: number
  text: string
  /** Undoes the action the message is about; no button when absent. */
  undo?: () => unknown
}

/** The message on screen, `null` when there is none; shared by the whole application. */
const current = ref<Toast | null>(null)
let lastId = 0

/** Message of the application: `show` replaces the one on screen, `dismiss` removes it. */
export function useToast() {
  /** Shows a message in place of the previous one. */
  function show(text: string, undo?: () => unknown): void {
    lastId += 1
    current.value = { id: lastId, text, ...(undo ? { undo } : {}) }
  }
  /** Removes the message. */
  function dismiss(): void {
    current.value = null
  }
  return { current, show, dismiss }
}
