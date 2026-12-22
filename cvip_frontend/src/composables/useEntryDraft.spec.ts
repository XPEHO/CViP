import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import { useEntryDraft } from './useEntryDraft'

/** What the page under test exposes of the composable. */
let panel: ReturnType<typeof useEntryDraft<{ name: string }>>

/** Page holding a panel draft. */
const Page = defineComponent({
  setup() {
    panel = useEntryDraft(() => ({ name: '' }))
    return () => h('p', 'Page')
  },
})

/** Mounts the page inside a router; returns the router to leave it. */
async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'camille@example.org',
    name: null,
    roles: ['consultant'],
    consultant_id: 'c1',
    must_change_password: false,
    capabilities: [],
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/page', component: Page },
      { path: '/ailleurs', component: { render: () => h('p', 'Ailleurs') } },
    ],
  })
  await router.push('/page')
  await router.isReady()
  mount(
    { render: () => h(RouterView) },
    {
      global: { plugins: [pinia, router] },
    },
  )
  return router
}

enableAutoUnmount(afterEach)

describe('useEntryDraft', () => {
  it('laisse partir sans rien demander tant que le panneau est inchangé', async () => {
    const router = await mountPage()
    panel.reset({ name: 'Kafka' })

    await router.push('/ailleurs')

    expect(router.currentRoute.value.path).toBe('/ailleurs')
  })

  it('demande confirmation quand la saisie du panneau a changé', async () => {
    const router = await mountPage()
    panel.draft.value = { name: 'Kaf' }

    const navigation = router.push('/ailleurs')
    await flushPromises()
    expect(panel.guard.asking.value).toBe(true)
    panel.guard.stay()
    await navigation

    expect(router.currentRoute.value.path).toBe('/page')
  })

  it('ne demande plus rien une fois le panneau vidé', async () => {
    const router = await mountPage()
    panel.draft.value = { name: 'Kaf' }
    panel.reset()

    await router.push('/ailleurs')

    expect(panel.draft.value).toEqual({ name: '' })
    expect(router.currentRoute.value.path).toBe('/ailleurs')
  })
})
