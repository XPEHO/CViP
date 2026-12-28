import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth/auth.api'
import type { SessionUser } from '@/api/auth/auth.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import LoginView from './LoginView.vue'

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
  capabilities: [],
}

/** Mounts the login page on a router of stub pages, opened at the given address. */
async function mountLogin(address = '/connexion') {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: RouteName.Home, component: stub },
      { path: '/connexion', name: RouteName.Login, component: LoginView },
      { path: '/mon-cv', name: RouteName.MyCv, component: stub },
      { path: '/mot-de-passe', name: RouteName.ChangePassword, component: stub },
      { path: '/consultants/c1', component: stub },
    ],
  })
  await router.push(address)
  await router.isReady()
  const wrapper = mount(LoginView, { global: { plugins: [router] } })
  return { wrapper, router }
}

/** Fills the form and submits it. */
async function signIn(wrapper: Awaited<ReturnType<typeof mountLogin>>['wrapper']) {
  await wrapper.get('#email').setValue('camille@example.org')
  await wrapper.get('#password').setValue('secret')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('LoginView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
  })

  it('ouvre l’écran d’accueil du rôle après la connexion', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ user: USER })
    const { wrapper, router } = await mountLogin()

    await signIn(wrapper)

    expect(authApi.login).toHaveBeenCalledWith('camille@example.org', 'secret')
    expect(router.currentRoute.value.name).toBe(RouteName.Home)
  })

  it('revient à la page demandée avant la connexion', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ user: USER })
    const { wrapper, router } = await mountLogin('/connexion?suite=/consultants/c1')

    await signIn(wrapper)

    expect(router.currentRoute.value.path).toBe('/consultants/c1')
  })

  it('impose le changement du mot de passe provisoire avant la page demandée', async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      user: { ...USER, must_change_password: true },
    })
    const { wrapper, router } = await mountLogin('/connexion?suite=/consultants/c1')

    await signIn(wrapper)

    expect(router.currentRoute.value.name).toBe(RouteName.ChangePassword)
  })

  it('annonce les identifiants refusés sur les deux champs', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError('INVALID_CREDENTIALS', 401, 'E-mail ou mot de passe incorrect.'),
    )
    const { wrapper, router } = await mountLogin()

    await signIn(wrapper)

    expect(wrapper.get('#login-error').text()).toBe('E-mail ou mot de passe incorrect.')
    for (const field of ['#email', '#password']) {
      expect(wrapper.get(field).attributes('aria-invalid')).toBe('true')
      expect(wrapper.get(field).attributes('aria-describedby')).toBe('login-error')
    }
    expect(router.currentRoute.value.name).toBe(RouteName.Login)
  })

  it('n’annonce pas d’identifiants refusés pour une autre erreur', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError('NETWORK_ERROR', 0, 'Le serveur est injoignable.'),
    )
    const { wrapper } = await mountLogin()

    await signIn(wrapper)

    expect(wrapper.get('#login-error').text()).toBe('Le serveur est injoignable.')
    expect(wrapper.get('#email').attributes('aria-invalid')).toBeUndefined()
  })
})
