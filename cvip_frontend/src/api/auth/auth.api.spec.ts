import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import * as api from './auth.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<undefined>>().mockResolvedValue(undefined),
}))

describe('auth.api', () => {
  beforeEach(() => {
    vi.mocked(request).mockClear()
  })

  const calls: [string, () => Promise<unknown>, string, RequestInit?][] = [
    [
      'login',
      () => api.login('a@example.org', 'secret'),
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email: 'a@example.org', password: 'secret' }) },
    ],
    ['getMe', () => api.getMe(), '/auth/me'],
    ['logout', () => api.logout(), '/auth/logout', { method: 'POST' }],
    [
      'changePassword',
      () => api.changePassword('old', 'new'),
      '/auth/me/password',
      { method: 'PATCH', body: JSON.stringify({ current_password: 'old', new_password: 'new' }) },
    ],
    ['listAccounts', () => api.listAccounts(), '/users'],
    [
      'createAccount',
      () => api.createAccount({ email: 'a@example.org', roles: ['hr'] }),
      '/users',
      { method: 'POST', body: JSON.stringify({ email: 'a@example.org', roles: ['hr'] }) },
    ],
    [
      'resetPassword',
      () => api.resetPassword('u1'),
      '/users/u1/reset-password',
      { method: 'POST' },
    ],
    [
      'setAccountActive',
      () => api.setAccountActive('u1', false),
      '/users/u1',
      { method: 'PATCH', body: JSON.stringify({ active: false }) },
    ],
    [
      'updateAccountRoles',
      () => api.updateAccountRoles('u1', ['consultant'], { first_name: 'Camille' }),
      '/users/u1',
      {
        method: 'PATCH',
        body: JSON.stringify({ roles: ['consultant'], first_name: 'Camille' }),
      },
    ],
    [
      'updateAccountRoles sans noms',
      () => api.updateAccountRoles('u1', ['hr']),
      '/users/u1',
      { method: 'PATCH', body: JSON.stringify({ roles: ['hr'] }) },
    ],
    [
      'updateAccountContact',
      () => api.updateAccountContact('u1', { name: 'Dominique Exemple', phone: null }),
      '/users/u1',
      { method: 'PATCH', body: JSON.stringify({ name: 'Dominique Exemple', phone: null }) },
    ],
  ]

  it.each(calls)('%s appelle la bonne route', async (_name, call, path, init) => {
    await call()

    expect(request).toHaveBeenCalledWith(...(init ? [path, init] : [path]))
  })

  it('donne un libellé à chaque rôle', () => {
    expect(Object.keys(api.ROLE_LABELS)).toEqual([
      'consultant',
      'commercial',
      'manager',
      'hr',
      'admin',
    ])
  })
})
