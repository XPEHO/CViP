import { describe, expect, it } from 'vitest'
import { localDate } from './date'

describe('date', () => {
  it('donne la date locale du jour au format AAAA-MM-JJ', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})
