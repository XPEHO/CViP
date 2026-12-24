import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/api/core/api-error'
import * as clientsApi from '@/api/clients/clients.api'
import type { Client, ClientSummary } from '@/api/clients/clients.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { Project } from '@/api/projects/projects.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import * as skillsApi from '@/api/referentials/skills.api'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ClientsView from './ClientsView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/shares/shares.api')
vi.mock('@/api/referentials/skills.api')
vi.mock('@/api/referentials/sectors.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Fictitious row of the list of clients. */
const row = (values: Partial<ClientSummary> = {}): ClientSummary => ({
  id: 'c1',
  name: 'Banque Ouest',
  sector_id: 's1',
  sector_name: 'Banque et assurance',
  city: 'Nantes',
  owner_id: 'u1',
  owner_name: 'Sophie Exemple',
  contact_count: 2,
  project_count: 2,
  archived_at: null,
  ...values,
})

const CLIENTS = [
  row(),
  row({
    id: 'c2',
    name: 'Transports Fictifs',
    sector_id: null,
    sector_name: null,
    project_count: 0,
    archived_at: '2026-06-01T00:00:00Z',
  }),
]

/** Screen whose width the test changes: below the breakpoint of the sheet when `narrow`. */
function stubScreen(narrow: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const media = {
    matches: narrow,
    addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', (query: string) =>
    query === '(width <= 67.5rem)' ? media : { matches: false },
  )
  return {
    /** Crosses the breakpoint, as a tablet turned round. */
    async resize(next: boolean) {
      media.matches = next
      listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent))
      await flushPromises()
    },
  }
}

/** Fictitious sheet of a client of the list, or of one that is not in it. */
const sheetOf = (id: string): Client => ({
  id,
  name: CLIENTS.find((client) => client.id === id)?.name ?? 'Client Absent',
  siret: null,
  sector_id: null,
  sector_name: null,
  address: null,
  postal_code: null,
  city: 'Nantes',
  country: 'France',
  email_domain: null,
  citation_rule: 'citable',
  anonymized_label: null,
  owner_id: 'u1',
  owner_name: 'Sophie Exemple',
  archived_at: null,
  created_at: '2026-01-01T00:00:00Z',
  contacts: [],
})

/** Sheet of a client where it is on the page: in a row of the list, or beside it. */
const sheetInList = () => document.querySelector('.clients li .sheet')

/** Mounts « Clients et projets » at an address; its sheet is a stub unless the real one is asked for. */
async function mountPage({ path = '/clients', realSheet = false } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'sophie@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities: ['manageClients', 'manageProjects'],
  }
  const stub = { template: '<p>fiche</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/clients', name: RouteName.Clients, component: ClientsView },
      { path: '/clients/:id', name: RouteName.Client, component: ClientsView, props: true },
      { path: '/projets', name: RouteName.Projects, component: ClientsView },
      { path: '/projets/:id', name: RouteName.Project, component: stub },
    ],
  })
  await router.push(path)
  await router.isReady()
  // Through the router view: the address gives the client, as in the application.
  const wrapper = mount(RouterView, {
    global: { plugins: [pinia, router], stubs: { ClientView: !realSheet, ProjectsView: true } },
    attachTo: document.body,
  })
  await flushPromises()
  /** Clicks the button with this text. */
  const click = async (name: string) => {
    await wrapper
      .findAll('button')
      .find((button) => button.text() === name)!
      .trigger('click')
    await flushPromises()
  }
  /** Entries of the list of clients. */
  const entries = () => wrapper.findAll('.clients a')
  return { wrapper, router, click, entries }
}

enableAutoUnmount(afterEach)

describe('ClientsView', () => {
  afterEach(() => vi.unstubAllGlobals())

  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: CLIENTS, total: 2 })
    vi.mocked(clientsApi.listAllClients).mockResolvedValue([CLIENTS[0]!])
    vi.mocked(clientsApi.listClientOwners).mockResolvedValue([{ id: 'u1', name: 'Sophie Exemple' }])
    vi.mocked(sectorsApi.listActiveSectors).mockResolvedValue([])
    vi.mocked(skillsApi.suggestSkillNames).mockResolvedValue([])
    vi.mocked(clientsApi.getClient).mockImplementation((id) => Promise.resolve(sheetOf(id)))
    vi.mocked(projectsApi.listProjects).mockResolvedValue({ items: [], total: 0 })
  })

  it('liste les clients avec leur secteur et leurs projets, le premier étant ouvert', async () => {
    const { wrapper, entries } = await mountPage()
    expect(wrapper.get('h1').text()).toBe('Clients et projets')
    expect(entries()[0]!.text()).toContain('Banque Ouest')
    expect(entries()[0]!.text()).toContain('Banque et assurance, 2 projets')
    expect(entries()[1]!.text()).toContain('archivé')
    expect(entries()[0]!.attributes('href')).toBe('/clients/c1')
    expect(entries()[0]!.attributes('aria-current')).toBe('true')
    expect(wrapper.find('client-view-stub').attributes('id')).toBe('c1')
  })

  it('cherche pendant la saisie, avec les cases cochées', async () => {
    const { wrapper } = await mountPage()
    await wrapper.get('#client-q').setValue(' banque ')
    await wrapper.get('form[role="search"] input[type=checkbox]').setValue(true)
    await flushPromises()
    expect(clientsApi.listClients).toHaveBeenLastCalledWith({ q: 'banque', mine: true })
  })

  it('charge les clients par pages', async () => {
    vi.mocked(clientsApi.listClients)
      .mockResolvedValueOnce({ items: [CLIENTS[0]!], total: 2 })
      .mockResolvedValueOnce({ items: [CLIENTS[1]!], total: 2 })
    const { entries, click } = await mountPage()
    await click('Afficher plus de clients')
    expect(clientsApi.listClients).toHaveBeenLastCalledWith({ offset: 1 })
    expect(entries()).toHaveLength(2)
  })

  it('annonce l’absence de client', async () => {
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: [], total: 0 })
    const { wrapper } = await mountPage()
    expect(wrapper.text()).toContain('Aucun client.')
    expect(wrapper.find('client-view-stub').exists()).toBe(false)
  })

  it('affiche l’erreur du serveur sans casser la page', async () => {
    vi.mocked(clientsApi.listClients).mockRejectedValue(
      new ApiError('INTERNAL_ERROR', 500, 'Erreur inattendue.'),
    )
    const { wrapper } = await mountPage()
    expect(wrapper.get('output').text()).toBe('Une erreur inattendue est survenue.')
  })

  it('crée un client depuis la fenêtre puis ouvre sa fiche', async () => {
    vi.mocked(clientsApi.createClient).mockResolvedValue({ id: 'c9' } as Client)
    const { wrapper, router, click } = await mountPage()
    expect(wrapper.find('form.client-form').exists()).toBe(false)
    expect(clientsApi.listClientOwners).not.toHaveBeenCalled()

    await click('Nouveau client')
    expect((wrapper.get('#client-owner').element as HTMLSelectElement).value).toBe('u1')
    await wrapper.get('#client-name').setValue('Nouveau Client')
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(clientsApi.createClient).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Nouveau Client', owner_id: 'u1', country: 'France' }),
    )
    expect(router.currentRoute.value.fullPath).toBe('/clients/c9')
  })

  it('garde la fenêtre ouverte sur un nom déjà pris', async () => {
    vi.mocked(clientsApi.createClient).mockRejectedValue(
      new ApiError('CLIENT_DUPLICATE', 409, 'Un client porte déjà ce nom.'),
    )
    const { wrapper, router, click } = await mountPage()
    await click('Nouveau client')
    await wrapper.get('#client-name').setValue('Banque Ouest')
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('dialog[open] [role=alert]').text()).toContain('porte déjà ce nom')
    expect(router.currentRoute.value.fullPath).toBe('/clients')
  })

  it('crée un projet chez le client à l’écran puis l’ouvre', async () => {
    vi.mocked(projectsApi.createProject).mockResolvedValue({ id: 'j9' } as Project)
    const { wrapper, router, click } = await mountPage()
    await click('Nouveau projet')
    await wrapper.get('#project-name').setValue(' Data ')
    await wrapper.get('#project-start').setValue('2026-03-01')
    // Typed but not added: the submission keeps it.
    await wrapper.get('#project-skill').setValue('Kafka')
    await wrapper.get('form.project-form').trigger('submit')
    await flushPromises()

    expect(projectsApi.createProject).toHaveBeenCalledWith({
      client_id: 'c1',
      name: 'Data',
      description: '',
      start_on: '2026-03-01',
      end_on: null,
      skills: ['Kafka'],
    })
    expect(router.currentRoute.value.path).toBe('/projets/j9')
  })

  it('passe des clients à tous les projets', async () => {
    const { wrapper, router } = await mountPage()
    await wrapper.get('input[type=radio][value=projects]').setValue()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/projets')
    expect(wrapper.find('projects-view-stub').exists()).toBe(true)
  })

  it('ouvre le premier client même si une recherche a dépassé le premier chargement', async () => {
    let late: () => void = () => undefined
    vi.mocked(clientsApi.listClients).mockReturnValueOnce(
      new Promise((resolve) => {
        late = () => resolve({ items: CLIENTS, total: 2 })
      }),
    )
    const { wrapper } = await mountPage()
    vi.mocked(clientsApi.listClients).mockReturnValueOnce(
      new Promise((resolve) => {
        setTimeout(() => resolve({ items: [CLIENTS[1]!], total: 1 }))
      }),
    )
    await wrapper.get('#client-q').setValue('transports')
    late()
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.find('client-view-stub').attributes('id')).toBe('c2'))
  })

  it('sur un grand écran, garde la fiche à côté de la liste, sans ligne à déplier', async () => {
    const { wrapper, entries } = await mountPage({ realSheet: true })
    expect(wrapper.get('h2').text()).toBe('Banque Ouest')
    expect(sheetInList()).toBeNull()
    expect(entries()[0]!.attributes('aria-expanded')).toBeUndefined()

    await entries()[0]!.trigger('click')
    await flushPromises()
    expect(wrapper.get('h2').text()).toBe('Banque Ouest')
    expect(entries()[0]!.attributes('href')).toBe('/clients/c1')
  })

  it('sur un petit écran, ne déplie rien au départ', async () => {
    stubScreen(true)
    const { wrapper, entries } = await mountPage()
    expect(wrapper.find('client-view-stub').exists()).toBe(false)
    expect(entries().map((entry) => entry.attributes('aria-expanded'))).toEqual(['false', 'false'])
  })

  it('sur un petit écran, déplie la fiche sous la ligne touchée et la replie ensuite', async () => {
    stubScreen(true)
    const { wrapper, router, entries } = await mountPage({ realSheet: true })
    const row = entries()[1]!
    ;(row.element as HTMLElement).focus()
    await row.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/clients/c2')
    expect(row.attributes('aria-expanded')).toBe('true')
    expect(sheetInList()!.closest('li')).toBe(row.element.parentElement)
    // Already named by the row: the title is only there for screen readers.
    expect(wrapper.get('h2').classes()).toContain('visually-hidden')
    expect(document.activeElement).toBe(row.element)

    await row.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/clients')
    expect(row.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('.sheet').exists()).toBe(false)
    expect(document.activeElement).toBe(row.element)
  })

  it('sur un petit écran, déplie le client de l’adresse', async () => {
    stubScreen(true)
    const { entries } = await mountPage({ path: '/clients/c2', realSheet: true })
    expect(entries()[1]!.attributes('aria-expanded')).toBe('true')
    expect(sheetInList()!.closest('li')).toBe(entries()[1]!.element.parentElement)
  })

  it('sur un petit écran, replie la fiche d’un client archivé que la liste ne montre plus', async () => {
    stubScreen(true)
    const { wrapper, router, click } = await mountPage({ path: '/clients/c1', realSheet: true })
    vi.mocked(clientsApi.archiveClient).mockResolvedValue({
      ...sheetOf('c1'),
      archived_at: '2026-06-01T00:00:00Z',
    })
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: [CLIENTS[1]!], total: 1 })
    await wrapper.get('button[aria-label="Autres actions"]').trigger('click')
    await flushPromises()
    await wrapper.get('[role=menuitem]').trigger('click')
    await click('Archiver')

    expect(router.currentRoute.value.fullPath).toBe('/clients')
    expect(document.querySelector('.sheet')).toBeNull()

    // « Annuler » outlives the sheet: the row comes back, folded.
    vi.mocked(clientsApi.restoreClient).mockResolvedValue(sheetOf('c1'))
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: CLIENTS, total: 2 })
    await useToast().current.value!.undo!()
    await flushPromises()
    expect(clientsApi.restoreClient).toHaveBeenCalledWith('c1')
    expect(wrapper.findAll('.clients a')).toHaveLength(2)
    expect(document.querySelector('.sheet')).toBeNull()
  })

  it('garde sous la liste la fiche d’un client qui n’y est pas', async () => {
    stubScreen(true)
    const { wrapper } = await mountPage({ path: '/clients/c9', realSheet: true })
    expect(sheetInList()).toBeNull()
    expect(wrapper.get('h2').text()).toBe('Client Absent')
    expect(wrapper.get('h2').classes()).not.toContain('visually-hidden')
  })

  it('remet la fiche sous la liste quand une recherche en retire la ligne', async () => {
    stubScreen(true)
    const { wrapper } = await mountPage({ path: '/clients/c1', realSheet: true })
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: [], total: 0 })
    await wrapper.get('#client-q').setValue('zzz')
    await flushPromises()
    expect(document.querySelector('.split .sheet h2')!.textContent).toBe('Banque Ouest')

    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: CLIENTS, total: 2 })
    await wrapper.get('#client-q').setValue('')
    await flushPromises()
    expect(sheetInList()).not.toBeNull()
  })

  it('change de largeur sans refaire la fiche ni perdre la saisie d’une fenêtre', async () => {
    const screen = stubScreen(true)
    const { wrapper, click } = await mountPage({ path: '/clients/c2', realSheet: true })
    const sheet = sheetInList()
    await click('Modifier')
    await wrapper.get('#client-name').setValue('Saisie en cours')
    const dialog = document.querySelector('dialog[open]')!
    // Moving an open window would take its modality away.
    expect(dialog.closest('.clients')).toBeNull()

    await screen.resize(false)
    expect(sheetInList()).toBeNull()
    expect(document.querySelector('.sheet')).toBe(sheet)
    expect(document.querySelector('dialog[open]')).toBe(dialog)
    expect((wrapper.get('#client-name').element as HTMLInputElement).value).toBe('Saisie en cours')

    await screen.resize(true)
    expect(sheetInList()).toBe(sheet)
    expect((wrapper.get('#client-name').element as HTMLInputElement).value).toBe('Saisie en cours')
    expect(clientsApi.getClient).toHaveBeenCalledTimes(1)
  })

  it('ouvre le premier client en repassant sur un grand écran sans client choisi', async () => {
    const screen = stubScreen(true)
    const { wrapper } = await mountPage()
    await screen.resize(false)
    expect(wrapper.find('client-view-stub').attributes('id')).toBe('c1')
  })

  it('sur un petit écran, annonce le chargement sous la ligne touchée', async () => {
    stubScreen(true)
    const { wrapper, entries } = await mountPage({ path: '/clients/c1', realSheet: true })
    vi.mocked(clientsApi.getClient).mockReturnValue(new Promise(() => undefined))
    await entries()[1]!.trigger('click')
    await flushPromises()
    expect(entries()[1]!.element.parentElement!.textContent).toContain('Chargement…')
    expect(wrapper.get('.sheet').attributes('inert')).toBeDefined()
  })

  it('sur un petit écran, ramène en vue la ligne choisie une fois sa fiche chargée', async () => {
    stubScreen(true)
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    const { entries } = await mountPage({ path: '/clients/c1', realSheet: true })
    // The address alone is not a choice of the reader.
    expect(scroll).not.toHaveBeenCalled()

    await entries()[1]!.trigger('click')
    await flushPromises()
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' })
    expect(scroll.mock.contexts[0]).toBe(entries()[1]!.element)

    // Folding moves nothing.
    await entries()[1]!.trigger('click')
    await flushPromises()
    expect(scroll).toHaveBeenCalledTimes(1)
    scroll.mockRestore()
  })
})
