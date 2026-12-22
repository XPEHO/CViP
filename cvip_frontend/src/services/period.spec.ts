import { describe, expect, it } from 'vitest'
import { missionPeriodText, periodText } from './period'

describe('period', () => {
  it('écrit une période fermée ou ouverte', () => {
    expect(periodText('2026-02-01', '2026-06-30')).toBe('Du 01/02/2026 au 30/06/2026')
    expect(periodText('2026-02-01', null)).toBe('À partir du 01/02/2026')
  })

  it('préfère la fin réelle d’une mission à sa fin prévue', () => {
    const mission = { start_on: '2026-02-01', planned_end_on: '2026-06-30', actual_end_on: null }
    expect(missionPeriodText(mission)).toBe('Du 01/02/2026 au 30/06/2026')
    expect(missionPeriodText({ ...mission, actual_end_on: '2026-05-31' })).toBe(
      'Du 01/02/2026 au 31/05/2026',
    )
  })
})
