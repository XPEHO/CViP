/** Draft being edited: whether it holds unsaved changes, and its past states for « Annuler » and « Rétablir ». */
import { computed, shallowRef } from 'vue'

/** Time during which the letters typed in the same field count as one change, in milliseconds. */
const TYPING = 1200
/** Most states kept. */
const DEPTH = 100

/** Draft with its history; `reset` opens one, `edit` changes it, `markSaved` takes the state now saved. */
export function useDraftHistory<T extends object>() {
  const draft = shallowRef<T | null>(null)
  const past = shallowRef<T[]>([])
  const next = shallowRef<T[]>([])
  const saved = shallowRef('')
  let typing = { field: '', at: 0 }

  const dirty = computed(() => draft.value !== null && JSON.stringify(draft.value) !== saved.value)

  /** Opens a saved state, without any history. */
  function reset(value: T): void {
    draft.value = value
    saved.value = JSON.stringify(value)
    past.value = []
    next.value = []
    typing = { field: '', at: 0 }
  }

  /** Changes the draft; the letters typed one after the other in the same `field` are undone together. */
  function edit(value: T, field = ''): void {
    if (!draft.value || value === draft.value) return
    const now = Date.now()
    const goesOn = field !== '' && field === typing.field && now - typing.at < TYPING
    typing = { field, at: now }
    if (!goesOn) past.value = [...past.value, draft.value].slice(-DEPTH)
    next.value = []
    draft.value = value
  }

  /** Goes back to the state before the last change. */
  function undo(): void {
    const state = past.value.at(-1)
    if (!state || !draft.value) return
    next.value = [...next.value, draft.value]
    past.value = past.value.slice(0, -1)
    draft.value = state
    typing = { field: '', at: 0 }
  }

  /** Puts back the last change undone. */
  function redo(): void {
    const state = next.value.at(-1)
    if (!state || !draft.value) return
    past.value = [...past.value, draft.value]
    next.value = next.value.slice(0, -1)
    draft.value = state
    typing = { field: '', at: 0 }
  }

  /** Takes `value` as the saved state of `sent`; what was typed since stays in the draft, still to save. */
  function markSaved(sent: T, value: T): void {
    if (draft.value === sent) {
      draft.value = value
      saved.value = JSON.stringify(value)
    } else saved.value = JSON.stringify(sent)
  }

  return {
    draft,
    dirty,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => next.value.length > 0),
    reset,
    edit,
    undo,
    redo,
    markSaved,
  }
}
