import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useAsked } from './useAsked'

/** Application where two addresses show the same screen, kept from one to the other, and a third another one. */
async function open() {
  const run = vi.fn<(what: string, target: string | undefined) => void>()
  const Screen = defineComponent({
    setup() {
      useAsked(run)
      return () => h('p')
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/clients', component: Screen },
      { path: '/projets', component: Screen },
      { path: '/autre', component: { render: () => h('p') } },
    ],
  })
  await router.push('/clients')
  mount({ render: () => h(RouterView) }, { global: { plugins: [router] } })
  await flushPromises()
  return { router, run }
}

describe('useAsked', () => {
  it('répond à une demande puis la retire de l’adresse', async () => {
    const { router, run } = await open()

    await router.push('/clients?faire=client&cible=a&q=beta')
    await flushPromises()

    expect(run).toHaveBeenCalledExactlyOnceWith('client', 'a')
    expect(router.currentRoute.value.fullPath).toBe('/clients?q=beta')
  })

  it('répond aussi à l’autre adresse du même écran', async () => {
    const { router, run } = await open()

    await router.push('/projets')
    await router.push('/projets?faire=projet')
    await flushPromises()

    expect(run).toHaveBeenCalledExactlyOnceWith('projet', undefined)
  })

  it('ne répond pas pour l’écran suivant', async () => {
    const { router, run } = await open()

    await router.push('/autre?faire=client')
    await flushPromises()

    expect(run).not.toHaveBeenCalled()
  })
})
