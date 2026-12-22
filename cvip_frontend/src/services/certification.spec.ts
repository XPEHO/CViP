import { describe, expect, it } from 'vitest'
import { expiresBeforeObtained, isExpired, isExpiringSoon } from './certification'
import { formatDate } from '@/utils/date'

describe('certification', () => {
  it('est expirée quand sa date d’expiration est passée, pas le jour même', () => {
    expect(isExpired('2026-12-02', '2026-12-03')).toBe(true)
    expect(isExpired('2026-12-03', '2026-12-03')).toBe(false)
    expect(isExpired('2027-01-01', '2026-12-03')).toBe(false)
  })

  it('n’expire jamais sans date d’expiration', () => {
    expect(isExpired(null, '2026-12-03')).toBe(false)
  })

  it('expire bientôt dans les 90 jours qui viennent, pas une fois expirée', () => {
    expect(isExpiringSoon('2027-03-03', '2026-12-03')).toBe(true)
    expect(isExpiringSoon('2026-12-03', '2026-12-03')).toBe(true)
    expect(isExpiringSoon('2027-03-04', '2026-12-03')).toBe(false)
    expect(isExpiringSoon('2026-12-02', '2026-12-03')).toBe(false)
    expect(isExpiringSoon(null, '2026-12-03')).toBe(false)
  })

  it('affiche une date au format JJ/MM/AAAA', () => {
    expect(formatDate('2027-01-15')).toBe('15/01/2027')
  })

  it('repère une expiration antérieure à l’obtention, pas le même jour ni une date manquante', () => {
    expect(expiresBeforeObtained({ obtained_on: '2024-03-01', expires_on: '2024-02-29' })).toBe(
      true,
    )
    expect(expiresBeforeObtained({ obtained_on: '2024-03-01', expires_on: '2024-03-01' })).toBe(
      false,
    )
    expect(expiresBeforeObtained({ obtained_on: null, expires_on: '2024-02-29' })).toBe(false)
    expect(expiresBeforeObtained({ obtained_on: '2024-03-01', expires_on: null })).toBe(false)
  })
})
