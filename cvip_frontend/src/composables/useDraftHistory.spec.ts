import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDraftHistory } from './useDraftHistory'

describe('useDraftHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** Draft opened on « a ». */
  function open() {
    const history = useDraftHistory<{ text: string }>()
    history.reset({ text: 'a' })
    return history
  }

  it('annule et rétablit chaque changement, et sait ce qui reste à enregistrer', () => {
    const history = open()
    expect([history.dirty.value, history.canUndo.value]).toEqual([false, false])

    history.edit({ text: 'b' })
    history.edit({ text: 'c' })
    expect(history.dirty.value).toBe(true)
    history.undo()
    expect(history.draft.value).toEqual({ text: 'b' })
    history.undo()
    expect([history.dirty.value, history.canUndo.value]).toEqual([false, false])
    history.redo()
    expect(history.draft.value).toEqual({ text: 'b' })
    history.edit({ text: 'd' })
    expect(history.canRedo.value).toBe(false)
  })

  it('annule d’un coup ce qui est tapé à la suite dans un même champ', () => {
    const history = open()
    history.edit({ text: 'ab' }, 'titre')
    vi.advanceTimersByTime(500)
    history.edit({ text: 'abc' }, 'titre')
    vi.advanceTimersByTime(2000)
    history.edit({ text: 'abcd' }, 'titre')
    history.undo()
    expect(history.draft.value).toEqual({ text: 'abc' })
    history.undo()
    expect(history.draft.value).toEqual({ text: 'a' })
  })

  it('garde l’historique après l’enregistrement', () => {
    const history = open()
    history.edit({ text: 'b' })
    history.markSaved(history.draft.value!, { text: 'b, relu' })
    expect(history.draft.value).toEqual({ text: 'b, relu' })
    expect(history.dirty.value).toBe(false)
    history.undo()
    expect(history.dirty.value).toBe(true)
  })

  it('ne perd pas ce qui est tapé pendant l’enregistrement', () => {
    const history = open()
    history.edit({ text: 'b' })
    const sent = history.draft.value!
    history.edit({ text: 'bc' })
    history.markSaved(sent, { text: 'b' })
    expect(history.draft.value).toEqual({ text: 'bc' })
    expect(history.dirty.value).toBe(true)
  })
})
