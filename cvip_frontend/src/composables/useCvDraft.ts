/** Master CV of the signed-in consultant being changed: its history, its saves, and what happens when it was changed elsewhere. */
import { ref, shallowRef } from 'vue'
import { getMasterCv, saveMasterCv } from '@/api/cv/cv.api'
import type { CvContent, MasterCv } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { useActionStatus } from '@/composables/useActionStatus'
import { useDraftHistory } from '@/composables/useDraftHistory'
import { mergeCv } from '@/services/cv-merge'
import { useSessionStore } from '@/stores/session'

/**
 * Draft of the master CV. A page with « Enregistrer » uses `edit`, `save` and, after a `conflict`, `reload`; a page
 * that saves each gesture uses `apply`, `stepBack` and `stepForth`.
 */
export function useCvDraft() {
  const consultantId = useSessionStore().user?.consultant_id ?? ''
  const { draft, dirty, reset, edit, undo, redo, markSaved } = useDraftHistory<CvContent>()
  const { status, pending, attempt } = useActionStatus()
  /** Master CV as last read or written: what the draft comes from, and the date a save sends. */
  const stored = shallowRef<MasterCv | null>(null)
  /** Whether a save was refused because the CV was changed elsewhere. */
  const conflict = ref(false)
  let queue: Promise<boolean> = Promise.resolve(true)
  /** Immediate saves refused so far: those asked before a refusal are dropped with it. */
  let refusals = 0

  /** Shows a CV read from the server, without any history. */
  function show(cv: MasterCv): void {
    stored.value = cv
    reset(cv.content)
    conflict.value = false
  }

  /** Reads the master CV. */
  async function load(): Promise<void> {
    await attempt(async () => show(await getMasterCv(consultantId)))
  }

  /** Sends the draft as it is now, on the date of the CV it comes from. */
  async function send(): Promise<boolean> {
    const sent = draft.value
    const base = stored.value
    if (!sent || !base) return false
    if (!dirty.value) return true
    return attempt(async () => {
      try {
        const cv = await saveMasterCv(consultantId, sent, base.updated_at)
        stored.value = cv
        markSaved(sent, cv.content)
      } catch (error) {
        if (error instanceof ApiError && error.code === 'CV_CONFLICT') conflict.value = true
        throw error
      }
    })
  }

  /** Runs after the saves already asked: two at once would send the same date, and the second be refused. */
  function inTurn(task: () => Promise<boolean>): Promise<boolean> {
    queue = queue.then(task)
    return queue
  }

  /** Saves the draft; returns whether it is saved. */
  const save = (): Promise<boolean> => inTurn(send)

  /** Saves what a gesture just changed; a refused change gives way to the CV of the server. */
  function commit(): Promise<boolean> {
    const asked = refusals
    return inTurn(async () => {
      if (asked !== refusals) return false
      if (await send()) return true
      refusals += 1
      if (conflict.value)
        status.value = {
          kind: 'error',
          text: 'Le CV a été modifié ailleurs. Voici sa dernière version : refaites votre changement.',
          code: 'CV_CONFLICT',
        }
      try {
        show(await getMasterCv(consultantId))
      } catch {
        if (stored.value) show(stored.value)
      }
      return false
    })
  }

  /** Makes a change and saves it at once; returns whether it is saved. */
  function apply(next: CvContent): Promise<boolean> {
    edit(next)
    return commit()
  }

  /** Undoes the last change and saves. */
  function stepBack(): Promise<boolean> {
    undo()
    return commit()
  }

  /** Puts back the last change undone and saves. */
  function stepForth(): Promise<boolean> {
    redo()
    return commit()
  }

  /** Drops what was typed since the last save. */
  function revert(): void {
    if (stored.value) reset(stored.value.content)
  }

  /** Reads the CV again and puts what was typed back onto it; returns the rubrics changed on both sides. */
  async function reload(): Promise<(keyof CvContent)[]> {
    let clashes: (keyof CvContent)[] = []
    await attempt(async () => {
      const cv = await getMasterCv(consultantId)
      const base = stored.value
      const typed = draft.value
      show(cv)
      if (!base || !typed) return
      const merged = mergeCv(base.content, typed, cv.content)
      clashes = merged.clashes
      if (JSON.stringify(merged.content) !== JSON.stringify(cv.content)) edit(merged.content)
    })
    return clashes
  }

  return {
    draft,
    stored,
    dirty,
    status,
    pending,
    conflict,
    load,
    edit,
    undo,
    redo,
    save,
    apply,
    stepBack,
    stepForth,
    revert,
    reload,
  }
}
