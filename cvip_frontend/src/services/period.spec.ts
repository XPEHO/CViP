import { describe, expect, it } from 'vitest'
import { monthPeriodText } from './period'

describe('period', () => {
  it('écrit la période d’une expérience par mois, comme sur le CV', () => {
    expect(monthPeriodText('2020-01-01', '2023-02-28')).toBe('01/2020 – 02/2023')
    expect(monthPeriodText('2023-03-01', null)).toBe('03/2023 – En cours')
  })
})
