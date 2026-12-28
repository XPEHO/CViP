import { beforeEach, describe, expect, it } from 'vitest'
import { snooze, snoozedTasks, unsnooze } from './snooze'

describe('rappel au lendemain', () => {
  beforeEach(() => localStorage.clear())

  it('met une tâche de côté jusqu’au lendemain, pour ce compte seulement', () => {
    snooze('u1', 'request:r1', '2026-12-22')

    expect(snoozedTasks('u1', '2026-12-22')).toEqual(new Set(['request:r1']))
    expect(snoozedTasks('u1', '2026-12-23').size).toBe(0)
    expect(snoozedTasks('u2', '2026-12-22').size).toBe(0)
  })

  it('se défait', () => {
    snooze('u1', 'bare', '2026-12-22')
    unsnooze('u1', 'bare', '2026-12-22')

    expect(snoozedTasks('u1', '2026-12-22').size).toBe(0)
  })

  it('oublie ce qui n’est plus de ce jour, et ignore un contenu illisible', () => {
    snooze('u1', 'bare', '2026-12-21')
    snooze('u1', 'idle', '2026-12-22')

    expect(localStorage.getItem('cvip.snoozed.u1')).toBe('{"idle":"2026-12-22"}')
    localStorage.setItem('cvip.snoozed.u1', 'pas du JSON')
    expect(snoozedTasks('u1', '2026-12-22').size).toBe(0)
  })
})
