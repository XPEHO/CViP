import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import * as settingsApi from '@/api/settings/settings.api'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import SettingsView from './SettingsView.vue'

vi.mock('@/api/settings/settings.api')
enableAutoUnmount(afterEach)

let router: Router

/** Mounts the page in a router, which its guard of unsaved changes needs. */
async function mountPage() {
  setActivePinia(createPinia())
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/reglages', component: SettingsView },
      { path: '/ailleurs', component: { template: '<p>ailleurs</p>' } },
    ],
  })
  await router.push('/reglages')
  await router.isReady()
  const wrapper = mount(
    { template: '<RouterView />' },
    { global: { plugins: [router] }, attachTo: document.body },
  )
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.mocked(settingsApi.getSettings).mockResolvedValue({
    stale_after_days: 180,
    retention_days: 30,
  })
  useToast().dismiss()
})

describe('SettingsView', () => {
  it('montre les valeurs enregistrées, sans rien à enregistrer', async () => {
    const wrapper = await mountPage()
    expect(wrapper.get<HTMLInputElement>('#stale_after_days').element.value).toBe('180')
    expect(wrapper.get<HTMLInputElement>('#retention_days').element.value).toBe('30')
    for (const button of wrapper.findAll('button[type="submit"]')) {
      expect(button.attributes('disabled')).toBeDefined()
    }
  })

  it('n’envoie que le réglage enregistré, et « Annuler » remet l’ancienne valeur', async () => {
    vi.mocked(settingsApi.updateSettings).mockResolvedValue({
      stale_after_days: 90,
      retention_days: 30,
    })
    const wrapper = await mountPage()
    await wrapper.get('#stale_after_days').setValue(90)
    await wrapper.findAll('form')[0]!.trigger('submit')
    await flushPromises()

    expect(settingsApi.updateSettings).toHaveBeenLastCalledWith({ stale_after_days: 90 })
    const toast = useToast().current.value
    expect(toast?.text).toBe('Délai enregistré')

    await toast?.undo?.()
    expect(settingsApi.updateSettings).toHaveBeenLastCalledWith({ stale_after_days: 180 })
  })

  it('refuse zéro et les nombres à virgule', async () => {
    const wrapper = await mountPage()
    const button = () => wrapper.findAll('button[type="submit"]')[0]!
    for (const value of [0, 1.5]) {
      await wrapper.get('#stale_after_days').setValue(value)
      expect(button().attributes('disabled')).toBeDefined()
    }
  })

  it('dit pourquoi une valeur ne s’enregistre pas', async () => {
    const wrapper = await mountPage()
    const field = () => wrapper.get('#stale_after_days')
    expect(wrapper.text()).not.toContain('un nombre entier de jours')

    for (const value of ['0', '1.5', '36501', '']) {
      await field().setValue(value)
      expect(field().attributes('aria-invalid')).toBe('true')
      const described = field().attributes('aria-describedby')!.split(' ').at(-1)
      expect(wrapper.get(`#${described}`).text()).toContain('un nombre entier de jours, de 1 à')
    }

    await field().setValue('90')
    expect(field().attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.text()).not.toContain('un nombre entier de jours')
  })

  it('reste sur la page quand « Enregistrer » avant de partir rencontre une valeur refusée', async () => {
    const wrapper = await mountPage()
    // Without a signed-in user, nothing is asked before leaving.
    useSessionStore().user = {
      id: 'me',
      email: 'moi@example.org',
      name: null,
      roles: ['admin'],
      consultant_id: null,
      must_change_password: false,
      capabilities: ['manageSettings'],
    }
    await wrapper.get('#stale_after_days').setValue(0)

    const leaving = router.push('/ailleurs')
    await flushPromises()
    const save = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent.includes('Enregistrer et quitter'),
    )
    save!.click()
    await flushPromises()
    await leaving

    expect(router.currentRoute.value.path).toBe('/reglages')
    expect(wrapper.text()).toContain('un nombre entier de jours')
  })
})
