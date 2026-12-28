import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth/auth.api'
import type { SessionUser } from '@/api/auth/auth.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ChangePasswordView from './ChangePasswordView.vue'

vi.mock('@/api/auth/auth.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))
enableAutoUnmount(afterEach)

const USER: SessionUser = {
  id: 'u1',
  email: 'camille@example.org',
  name: null,
  roles: ['consultant'],
  consultant_id: 'c1',
  must_change_password: false,
  capabilities: [],
}

/** Mounts the page for a signed-in user on a router of stub pages. */
async function mountPage(user: SessionUser = USER) {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: RouteName.Home, component: stub },
      { path: '/mot-de-passe', name: RouteName.ChangePassword, component: ChangePasswordView },
      { path: '/mon-cv', name: RouteName.MyCv, component: stub },
    ],
  })
  await router.push('/mot-de-passe')
  await router.isReady()
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = user
  const wrapper = mount(ChangePasswordView, { global: { plugins: [router, pinia] } })
  return { wrapper, router }
}

/** Fills both fields and submits. */
async function submit(
  wrapper: Awaited<ReturnType<typeof mountPage>>['wrapper'],
  next = 'Nouveau-mdp-fictif-1',
) {
  await wrapper.get('#password-current').setValue('provisoire')
  await wrapper.get('#password-next').setValue(next)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('ChangePasswordView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('après un mot de passe provisoire, la fenêtre ne se quitte qu’en se déconnectant', async () => {
    const { wrapper } = await mountPage({ ...USER, must_change_password: true })

    expect(wrapper.find('.alert').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="Fermer"]').exists()).toBe(false)
    expect(wrapper.findAll('button').map((button) => button.text())).toEqual([
      'Se déconnecter',
      'Changer le mot de passe',
    ])
  })

  it('change le mot de passe puis ouvre l’écran du rôle', async () => {
    vi.mocked(authApi.changePassword).mockResolvedValue({ user: USER })
    const { wrapper, router } = await mountPage({ ...USER, must_change_password: true })

    await submit(wrapper)

    expect(authApi.changePassword).toHaveBeenCalledWith('provisoire', 'Nouveau-mdp-fictif-1')
    expect(router.currentRoute.value.name).toBe(RouteName.Home)
  })

  it('coche la règle quand le nouveau mot de passe la suit', async () => {
    const { wrapper } = await mountPage()

    await wrapper.get('#password-next').setValue('tout-en-minuscules')
    expect(wrapper.find('.policy--met').exists()).toBe(false)
    await wrapper.get('#password-next').setValue('Nouveau-mdp-fictif-1')
    expect(wrapper.find('.policy--met').exists()).toBe(true)
  })

  it.each([
    ['INVALID_CURRENT_PASSWORD', '#password-current'],
    ['WEAK_PASSWORD', '#password-next'],
  ] as const)('signale le refus %s sur son champ', async (code, field) => {
    vi.mocked(authApi.changePassword).mockRejectedValue(new ApiError(code, 400, 'Refusé.'))
    const { wrapper } = await mountPage()

    await submit(wrapper)

    expect(wrapper.get(field).attributes('aria-invalid')).toBe('true')
    expect(wrapper.findAll('[aria-invalid]')).toHaveLength(1)
    expect(wrapper.get('#password-error').text()).toBe('Refusé.')
  })
})
