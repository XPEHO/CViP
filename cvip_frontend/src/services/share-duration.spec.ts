import { describe, expect, it } from 'vitest'
import { addDays, longestExtension } from './share-duration'

const NOW = new Date('2027-01-10T10:00:00Z')

describe('longestExtension', () => {
  it('s’arrête 90 jours après aujourd’hui', () => {
    const end = addDays(NOW.toISOString(), 20).toISOString()
    const days = longestExtension(end, NOW)
    const limit = NOW.getTime() + 90 * 24 * 60 * 60 * 1000
    expect(addDays(end, days).getTime()).toBeLessThanOrEqual(limit)
    expect(addDays(end, days + 1).getTime()).toBeGreaterThan(limit)
  })

  it('vaut zéro pour un accès déjà ouvert au plus long', () => {
    expect(longestExtension('2027-04-10T10:00:00Z', NOW)).toBe(0)
    expect(longestExtension('2027-06-01T10:00:00Z', NOW)).toBe(0)
  })
})
