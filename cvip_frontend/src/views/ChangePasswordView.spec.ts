import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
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

/** Fills the three fields and submits. */
async function submit(
  wrapper: Awaited<ReturnType<typeof mountPage>>['wrapper'],
  values: { next: string; confirmation: string },
) {
  await wrapper.get('#current').setValue('provisoire')
  await wrapper.get('#next').setValue(values.next)
  await wrapper.get('#confirmation').setValue(values.confirmation)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('ChangePasswordView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('rappelle le mot de passe provisoire à la première connexion seulement', async () => {
    const first = await mountPage({ ...USER, must_change_password: true })
    const later = await mountPage()

    expect(first.wrapper.find('.alert').exists()).toBe(true)
    expect(later.wrapper.find('.alert').exists()).toBe(false)
  })

  it('change le mot de passe puis ouvre l’écran du rôle', async () => {
    vi.mocked(authApi.changePassword).mockResolvedValue({ user: USER })
    const { wrapper, router } = await mountPage({ ...USER, must_change_password: true })

    await submit(wrapper, { next: 'Nouveau-mdp-fictif-1', confirmation: 'Nouveau-mdp-fictif-1' })

    expect(authApi.changePassword).toHaveBeenCalledWith('provisoire', 'Nouveau-mdp-fictif-1')
    expect(router.currentRoute.value.name).toBe(RouteName.MyCv)
  })

  it('refuse deux saisies différentes sans appeler le serveur', async () => {
    const { wrapper } = await mountPage()

    await submit(wrapper, { next: 'Nouveau-mdp-fictif-1', confirmation: 'Autre-mdp-fictif-1' })

    expect(authApi.changePassword).not.toHaveBeenCalled()
    expect(wrapper.get('#password-error').text()).toContain('différentes')
    expect(wrapper.get('#confirmation').attributes('aria-invalid')).toBe('true')
  })

  it('signale le mot de passe actuel refusé sur son champ', async () => {
    vi.mocked(authApi.changePassword).mockRejectedValue(
      new ApiError('INVALID_CURRENT_PASSWORD', 400, 'Mot de passe actuel incorrect.'),
    )
    const { wrapper } = await mountPage()

    await submit(wrapper, { next: 'Nouveau-mdp-fictif-1', confirmation: 'Nouveau-mdp-fictif-1' })

    expect(wrapper.get('#current').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#current').attributes('aria-describedby')).toBe('password-error')
    expect(wrapper.get('#next').attributes('aria-invalid')).toBeUndefined()
  })

  it('signale un mot de passe trop faible sur le nouveau champ, avec la règle', async () => {
    vi.mocked(authApi.changePassword).mockRejectedValue(
      new ApiError('WEAK_PASSWORD', 400, 'Mot de passe trop faible.'),
    )
    const { wrapper } = await mountPage()

    await submit(wrapper, { next: 'faible', confirmation: 'faible' })

    expect(wrapper.get('#next').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#next').attributes('aria-describedby')).toBe('policy password-error')
  })

  it('ne signale aucun champ pour une autre erreur', async () => {
    vi.mocked(authApi.changePassword).mockRejectedValue(
      new ApiError('NETWORK_ERROR', 0, 'Le serveur est injoignable.'),
    )
    const { wrapper } = await mountPage()

    await submit(wrapper, { next: 'Nouveau-mdp-fictif-1', confirmation: 'Nouveau-mdp-fictif-1' })

    expect(wrapper.get('#password-error').text()).toBe('Le serveur est injoignable.')
    expect(wrapper.findAll('[aria-invalid]')).toHaveLength(0)
  })
})
