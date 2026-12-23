/** Keyboard shortcuts of a page that changes a CV: save, undo and redo. */
import { onBeforeUnmount, onMounted } from 'vue'

/** Ctrl+S saves from anywhere; Ctrl+Z and Ctrl+Y undo and redo outside the fields, which undo their own typing. */
export function useDraftShortcuts(actions: {
  /** Whether the page takes a change now: not while a window is over it. */
  enabled: () => boolean
  save: () => unknown
  undo: () => unknown
  redo: () => unknown
}) {
  /** Runs the action of a shortcut, instead of that of the browser. */
  function onKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || !actions.enabled()) return
    const key = event.key.toLowerCase()
    if (key === 's') {
      event.preventDefault()
      void actions.save()
      return
    }
    const back = key === 'z' && !event.shiftKey
    const forth = key === 'y' || (key === 'z' && event.shiftKey)
    const target = event.target as HTMLElement
    const typing =
      target.matches('input:not([type=checkbox]), textarea') || target.isContentEditable
    if (typing || !(back || forth)) return
    event.preventDefault()
    void (back ? actions.undo() : actions.redo())
  }
  onMounted(() => document.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
}
