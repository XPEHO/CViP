import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as authApi from '@/api/auth/auth.api'
import type { Session, SessionUser } from '@/api/auth/auth.api'
import { ApiError } from '@/api/core/api-error'
import { setSessionExpiredHandler } from '@/api/core/http-client'
import { useSessionStore } from './session'

vi.mock('@/api/auth/auth.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const USER: SessionUser = {
  id: 'u1',
  email: 'camille@example.org',
  name: null,
  roles: ['consultant'],
  consultant_id: 'c1',
  must_change_password: false,
  capabilities: ['writeVersions'],
}
const SESSION: Session = { user: USER }

describe('session store', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    sessionStorage.clear()
    setActivePinia(createPinia())
  })

  it('ouvre la session à la connexion sans rien stocker dans le navigateur', async () => {
    vi.mocked(authApi.login).mockResolvedValue(SESSION)
    const session = useSessionStore()

    expect(await session.login('camille@example.org', 'secret')).toEqual(USER)

    expect(session.user).toEqual(USER)
    expect(sessionStorage.length).toBe(0)
    expect(localStorage.length).toBe(0)
  })

  it('remplace l’utilisateur après un changement de mot de passe', async () => {
    vi.mocked(authApi.changePassword).mockResolvedValue({
      user: { ...USER, must_change_password: false },
    })
    const session = useSessionStore()
    session.user = { ...USER, must_change_password: true }

    await session.changePassword('ancien', 'nouveau')

    expect(session.user?.must_change_password).toBe(false)
  })

  it('indique les droits de l’utilisateur', () => {
    const session = useSessionStore()
    expect(session.can('writeVersions')).toBe(false)

    session.user = USER

    expect(session.can('writeVersions')).toBe(true)
    expect(session.can('manageAccounts')).toBe(false)
  })

  it('ferme la session sur le serveur puis sur la page', async () => {
    vi.mocked(authApi.login).mockResolvedValue(SESSION)
    vi.mocked(authApi.logout).mockResolvedValue()
    const session = useSessionStore()
    await session.login('camille@example.org', 'secret')

    await session.logout()

    expect(authApi.logout).toHaveBeenCalled()
    expect(session.user).toBeNull()
  })

  it('oublie l’utilisateur même si le serveur est injoignable à la déconnexion', async () => {
    vi.mocked(authApi.login).mockResolvedValue(SESSION)
    vi.mocked(authApi.logout).mockRejectedValue(new ApiError('NETWORK_ERROR', 0, 'Injoignable.'))
    const session = useSessionStore()
    await session.login('camille@example.org', 'secret')

    await session.logout()

    expect(session.user).toBeNull()
  })

  it('demande au serveur qui est connecté au premier chargement, une seule fois', async () => {
    vi.mocked(authApi.getMe).mockResolvedValue(USER)
    const session = useSessionStore()

    await session.restore()
    await session.restore()

    expect(session.user).toEqual(USER)
    expect(authApi.getMe).toHaveBeenCalledTimes(1)
  })

  it('ne redemande pas après un refus (401) ni après une déconnexion', async () => {
    vi.mocked(authApi.getMe).mockRejectedValue(new ApiError('AUTH_REQUIRED', 401, 'Requise.'))
    const session = useSessionStore()

    await session.restore()
    await session.restore()

    expect(session.user).toBeNull()
    expect(authApi.getMe).toHaveBeenCalledTimes(1)
  })

  it('redemande à la navigation suivante quand le serveur est injoignable', async () => {
    vi.mocked(authApi.getMe)
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 0, 'Injoignable.'))
      .mockResolvedValueOnce(USER)
    const session = useSessionStore()

    await session.restore()
    expect(session.user).toBeNull()
    await session.restore()

    expect(session.user).toEqual(USER)
  })

  it('oublie la session quand le serveur y met fin (jeton invalide sur une requête)', async () => {
    vi.mocked(authApi.login).mockResolvedValue(SESSION)
    const session = useSessionStore()
    await session.login('camille@example.org', 'secret')
    const handler = vi.mocked(setSessionExpiredHandler).mock.calls.at(-1)?.[0]

    handler?.()

    expect(session.user).toBeNull()
  })
})
