import { describe, expect, it } from 'vitest'
import { ageLabel, freshestDate, freshnessText, isStale } from './cv-freshness'

const NOW = new Date('2026-11-27T12:00:00Z')

describe('ageLabel', () => {
  it.each([
    ['2026-11-27T08:00:00Z', 'Aujourd’hui'],
    ['2026-11-26T12:00:00Z', 'Il y a 1 jour'],
    ['2026-11-18T12:00:00Z', 'Il y a 9 jours'],
    ['2026-10-20T12:00:00Z', 'Il y a 1 mois'],
    ['2026-07-27T12:00:00Z', 'Il y a 4 mois'],
    ['2025-09-27T12:00:00Z', 'Il y a 14 mois'],
  ])('%s → %s', (date, expected) => {
    expect(ageLabel(date, NOW)).toBe(expected)
  })
})

describe('freshestDate', () => {
  it.each([
    ['2026-03-01T12:00:00Z', null, '2026-03-01T12:00:00Z'],
    ['2026-03-01T12:00:00Z', '2026-11-20T12:00:00Z', '2026-11-20T12:00:00Z'],
    ['2026-11-25T12:00:00Z', '2026-11-20T12:00:00Z', '2026-11-25T12:00:00Z'],
  ])('modifié le %s, confirmé le %s → %s', (updated, confirmed, expected) => {
    expect(freshestDate(updated, confirmed)).toBe(expected)
  })
})

describe('isStale', () => {
  it('signale un CV non mis à jour depuis au moins le nombre de jours donné', () => {
    expect(isStale('2026-05-31T12:00:00Z', NOW, 180)).toBe(true)
    expect(isStale('2026-06-01T12:00:00Z', NOW, 180)).toBe(false)
  })
})

describe('freshnessText', () => {
  it('distingue une mise à jour d’une confirmation', () => {
    expect(freshnessText(NOW.toISOString(), null, NOW)).toBe('Mis à jour aujourd’hui')
    expect(freshnessText('2026-03-01T12:00:00Z', NOW.toISOString(), NOW)).toBe(
      'Confirmé à jour aujourd’hui',
    )
  })
})
