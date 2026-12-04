import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/core/api-error'
import { useActionStatus } from './useActionStatus'

describe('useActionStatus', () => {
  it('affiche le message de succès et indique la réussite', async () => {
    const { status, attempt } = useActionStatus()
    expect(await attempt(async () => undefined, 'Enregistré.')).toBe(true)
    expect(status.value).toEqual({ kind: 'success', text: 'Enregistré.' })
  })

  it('affiche le message de l’erreur et indique l’échec', async () => {
    const { status, pending, attempt } = useActionStatus()
    const ok = await attempt(async () => {
      throw new ApiError('FORBIDDEN', 403, 'Action non autorisée pour votre rôle.')
    })
    expect(ok).toBe(false)
    expect(status.value).toEqual({
      kind: 'error',
      text: 'Action non autorisée pour votre rôle.',
      code: 'FORBIDDEN',
    })
    expect(pending.value).toBe(false)
  })

  it('efface le message précédent au début d’une action', async () => {
    const { status, attempt, fail } = useActionStatus()
    fail('Choisissez au moins un rôle.')
    await attempt(async () => {
      expect(status.value).toBeNull()
    })
    expect(status.value).toBeNull()
  })
})
