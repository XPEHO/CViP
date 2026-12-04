import { describe, expect, it } from 'vitest'
import { shareState } from './share-state'

const NOW = new Date('2026-11-27T12:00:00Z')

describe('shareState', () => {
  it('est actif tant que le partage n’est ni révoqué ni expiré', () => {
    expect(shareState({ revoked_at: null, expires_at: '2026-12-18T00:00:00Z' }, NOW)).toBe('active')
  })

  it('est expiré après la date d’expiration', () => {
    expect(shareState({ revoked_at: null, expires_at: '2026-11-20T00:00:00Z' }, NOW)).toBe(
      'expired',
    )
  })

  it('est révoqué même s’il est aussi expiré', () => {
    expect(
      shareState({ revoked_at: '2026-11-01T00:00:00Z', expires_at: '2026-11-20T00:00:00Z' }, NOW),
    ).toBe('revoked')
  })
})
