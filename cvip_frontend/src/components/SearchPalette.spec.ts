import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { FileText } from '@lucide/vue'
import type { Capability } from '@/api/auth/auth.api'
import * as clientsApi from '@/api/clients/clients.api'
import type { ClientSummary } from '@/api/clients/clients.api'
import * as cvApi from '@/api/cv/cv.api'
import type { ConsultantSummary } from '@/api/cv/cv.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { ProjectSummary } from '@/api/projects/projects.api'
import { versionAsked } from '@/composables/useCreateActions'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import SearchPalette from './SearchPalette.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/cv/cv.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const ALL: Capability[] = ['readAllCvs', 'writeVersions', 'manageClients', 'manageProjects']

const consultant = (id: string, first: string) =>
  ({
    id,
    first_name: first,
    last_name: 'Exemple',
    job_title: 'Testeuse',
    skills: ['SQL'],
  }) as ConsultantSummary

const version = {
  id: 'v1',
  name: 'AO fictif',
  client: { id: 'cl1', name: 'Banque Ouest' },
  consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
} as Awaited<ReturnType<typeof cvApi.listVersionNames>>[number]

/** Mounts the search of a user with these capabilities, closed. */
async function mountPalette(capabilities: Capability[] = ALL) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'victor@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities,
  }
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: Object.values(RouteName).map((name) => ({
      path: name === RouteName.Home ? '/' : `/${name}/:id?`,
      name,
      component: stub,
    })),
  })
  await router.push('/')
  const wrapper = mount(SearchPalette, {
    props: { pages: [{ name: RouteName.Consultants, label: 'Consultants', icon: FileText }] },
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  /** Presses Ctrl K on the page. */
  const shortcut = async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    await flushPromises()
  }
  /** Names of the lines shown. */
  const options = () => wrapper.findAll('[role="option"] b').map((option) => option.text())
  const field = () => wrapper.get('input[role="combobox"]')
  /** Presses a key in the field. */
  const press = async (key: string) => {
    await field().trigger('keydown', { key })
    await flushPromises()
  }
  return { wrapper, router, shortcut, options, field, press }
}

enableAutoUnmount(afterEach)

describe('SearchPalette', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.listConsultants).mockResolvedValue([
      consultant('c2', 'Inès'),
      consultant('c1', 'Camille'),
    ])
    vi.mocked(cvApi.listVersionNames).mockResolvedValue([version])
    vi.mocked(clientsApi.listAllClients).mockResolvedValue([
      { id: 'cl1', name: 'Banque Ouest', sector_name: null } as ClientSummary,
    ])
    vi.mocked(projectsApi.listAllProjects).mockResolvedValue([
      { id: 'p1', name: 'Portail', client_name: 'Banque Ouest' } as ProjectSummary,
    ])
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('s’ouvre et se ferme par Ctrl K, avec les pages, les fiches et les actions', async () => {
    const { wrapper, shortcut, options } = await mountPalette()
    expect(wrapper.find('dialog').exists()).toBe(false)

    await shortcut()

    expect(wrapper.findAll('[role="group"] > p').map((p) => p.text())).toEqual([
      'Aller à',
      'Consultants',
      'Versions',
      'Clients et projets',
      'Actions',
    ])
    expect(options()).toEqual(
      expect.arrayContaining(['Camille Exemple', 'AO fictif', 'Banque Ouest', 'Portail']),
    )
    expect(wrapper.get('output').text()).toMatch(/résultats$/)

    await shortcut()
    expect(wrapper.find('dialog').exists()).toBe(false)
  })

  it('ne lit et ne montre que ce que les droits permettent', async () => {
    const { shortcut, options } = await mountPalette([])

    await shortcut()

    expect(cvApi.listConsultants).not.toHaveBeenCalled()
    expect(cvApi.listVersionNames).not.toHaveBeenCalled()
    expect(clientsApi.listAllClients).not.toHaveBeenCalled()
    expect(options()).toEqual(['Consultants', 'Changer le mot de passe'])
  })

  it('choisit aux flèches et ouvre avec Entrée', async () => {
    const { wrapper, router, shortcut, field, press } = await mountPalette()
    await shortcut()
    await field().setValue('camille')
    const chosen = () => wrapper.get('[role="option"][aria-selected="true"] b').text()
    expect(chosen()).toBe('Camille Exemple')

    await press('ArrowDown')
    expect(chosen()).toBe('AO fictif')
    await press('ArrowUp')
    await press('Enter')

    expect(router.currentRoute.value.fullPath).toBe(`/${RouteName.ConsultantVersions}/c1`)
    expect(wrapper.find('dialog').exists()).toBe(false)
  })

  it.each([
    ['AO fictif', `/${RouteName.Version}/v1`],
    ['Portail', `/${RouteName.Project}/p1`],
    ['Banque Ouest', `/${RouteName.Client}/cl1`],
    ['Consultants', `/${RouteName.Consultants}`],
  ])('ouvre « %s » au clic', async (title, address) => {
    const { wrapper, router, shortcut } = await mountPalette()
    await shortcut()

    const line = wrapper.findAll('[role="option"]').find((o) => o.get('b').text() === title)!
    await line.trigger('pointermove')
    await line.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(address)
  })

  it('lance une action, et demande la fenêtre du mot de passe', async () => {
    const { wrapper, shortcut, field, press } = await mountPalette()
    const before = versionAsked.value
    await shortcut()
    await field().setValue('nouvelle version')
    await press('Enter')
    expect(versionAsked.value).toBe(before + 1)

    await shortcut()
    await field().setValue('mot de passe')
    await press('Enter')

    expect(wrapper.emitted('password')).toHaveLength(1)
  })

  it('dit quand rien ne correspond, sans que les touches ne fassent rien', async () => {
    const { wrapper, router, shortcut, field, press } = await mountPalette()
    await shortcut()
    await field().setValue('rien de tel')

    await press('ArrowDown')
    await press('Enter')

    expect(wrapper.text()).toContain('Rien ne correspond.')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('garde ce qui a été lu quand une lecture échoue, et le signale', async () => {
    vi.mocked(cvApi.listConsultants).mockRejectedValue(new Error('panne'))
    const { wrapper, shortcut, options } = await mountPalette()

    await shortcut()

    expect(wrapper.get('[role="alert"]').text()).toContain('n’a pas pu être lue')
    expect(options()).toContain('AO fictif')
  })

  it('annonce la recherche en cours, et laisse tomber la réponse d’une ouverture fermée', async () => {
    vi.mocked(cvApi.listConsultants).mockReturnValue(new Promise(() => undefined))
    const { wrapper, shortcut } = await mountPalette()

    await shortcut()

    expect(wrapper.get('output').text()).toBe('Recherche en cours')
  })

  it('se ferme par la croix, à côté de la fenêtre, avec Échap et en changeant de page', async () => {
    const { wrapper, router, shortcut } = await mountPalette()
    const closed = () => !wrapper.find('dialog').exists()

    await shortcut()
    await wrapper.get('button[aria-label="Fermer"]').trigger('click')
    expect(closed()).toBe(true)

    await shortcut()
    await wrapper.get('input').trigger('click')
    expect(closed()).toBe(false)
    await wrapper.get('dialog').trigger('click')
    expect(closed()).toBe(true)

    await shortcut()
    await wrapper.get('dialog').trigger('cancel')
    expect(closed()).toBe(true)

    await shortcut()
    await router.push({ name: RouteName.Consultants })
    await flushPromises()
    expect(closed()).toBe(true)
  })

  it('ne recouvre pas une autre fenêtre ouverte', async () => {
    const { wrapper, shortcut } = await mountPalette()
    const other = document.createElement('dialog')
    other.setAttribute('open', '')
    document.body.append(other)

    await shortcut()

    expect(wrapper.find('dialog').exists()).toBe(false)
  })

  it('ne s’ouvre qu’une fois, et rend le focus à ce qui l’a ouverte', async () => {
    const { wrapper } = await mountPalette()
    const opener = document.createElement('button')
    document.body.append(opener)
    const palette = wrapper.vm as unknown as { open: (from?: HTMLElement) => Promise<void> }

    await palette.open(opener)
    await palette.open(opener)
    await flushPromises()
    await wrapper.get('button[aria-label="Fermer"]').trigger('click')

    expect(cvApi.listConsultants).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(opener)
  })
})
