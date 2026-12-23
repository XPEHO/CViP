import { describe, expect, it } from 'vitest'
import { missionPeriodText, monthPeriodText, periodText } from './period'

describe('period', () => {
  it('écrit une période fermée ou ouverte', () => {
    expect(periodText('2026-02-01', '2026-06-30')).toBe('Du 01/02/2026 au 30/06/2026')
    expect(periodText('2026-02-01', null)).toBe('À partir du 01/02/2026')
  })

  it('écrit la période d’une expérience par mois, comme sur le CV', () => {
    expect(monthPeriodText('2020-01-01', '2023-02-28')).toBe('01/2020 – 02/2023')
    expect(monthPeriodText('2023-03-01', null)).toBe('03/2023 – En cours')
  })

  it('préfère la fin réelle d’une mission à sa fin prévue', () => {
    const mission = { start_on: '2026-02-01', planned_end_on: '2026-06-30', actual_end_on: null }
    expect(missionPeriodText(mission)).toBe('Du 01/02/2026 au 30/06/2026')
    expect(missionPeriodText({ ...mission, actual_end_on: '2026-05-31' })).toBe(
      'Du 01/02/2026 au 31/05/2026',
    )
  })
})
