import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/core/api-error'
import * as clientsApi from '@/api/clients/clients.api'
import type { Client, ClientSummary } from '@/api/clients/clients.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ClientsView from './ClientsView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/referentials/sectors.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const CLIENTS: ClientSummary[] = [
  {
    id: 'c1',
    name: 'Banque Ouest',
    sector_id: 's1',
    sector_name: 'Banque et assurance',
    city: 'Nantes',
    owner_id: 'u1',
    owner_name: 'Sophie Exemple',
    contact_count: 2,
    archived_at: null,
  },
  {
    id: 'c2',
    name: 'Transports Fictifs',
    sector_id: null,
    sector_name: null,
    city: null,
    owner_id: 'u2',
    owner_name: 'Alex Fictif',
    contact_count: 0,
    archived_at: '2026-06-01T00:00:00Z',
  },
]

/** Mounts the list on a router that knows the sheet page. */
async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'sophie@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities: ['manageClients'],
  }
  const stub = { template: '<p>fiche</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/clients', name: RouteName.Clients, component: ClientsView },
      { path: '/clients/:id', name: RouteName.Client, component: stub },
    ],
  })
  await router.push('/clients')
  await router.isReady()
  const wrapper = mount(ClientsView, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

describe('ClientsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: CLIENTS, total: 2 })
    vi.mocked(clientsApi.listClientOwners).mockResolvedValue([
      { id: 'u1', name: 'Sophie Exemple' },
      { id: 'u2', name: 'Alex Fictif' },
    ])
    vi.mocked(sectorsApi.listActiveSectors).mockResolvedValue([
      {
        id: 's1',
        name_fr: 'Banque et assurance',
        name_en: null,
        active: true,
        merged_into_id: null,
      },
    ])
  })

  it('liste les clients avec leur secteur, leur ville, leur responsable et leurs contacts', async () => {
    const { wrapper } = await mountPage()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Banque Ouest')
    expect(rows[0]!.text()).toContain('Banque et assurance · Nantes')
    expect(rows[0]!.text()).toContain('Sophie Exemple')
    expect(rows[0]!.findAll('td')[2]!.text()).toBe('2')
    expect(rows[0]!.get('a').attributes('href')).toBe('/clients/c1')
    expect(wrapper.text()).toContain('2 clients')
  })

  it('signale un client archivé et n’affiche que ce qui est connu de son adresse', async () => {
    const { wrapper } = await mountPage()
    const archived = wrapper.findAll('tbody tr')[1]!
    expect(archived.get('.badge').text()).toBe('Archivé')
    expect(archived.text()).not.toContain(' · ')
    expect(wrapper.findAll('tbody tr')[0]!.find('.badge').exists()).toBe(false)
  })

  it('cherche par nom, secteur, responsable et archives avec les filtres posés', async () => {
    const { wrapper } = await mountPage()
    expect(clientsApi.listClients).toHaveBeenLastCalledWith({})

    await wrapper.get('#client-q').setValue(' banque ')
    await wrapper.get('#client-sector-filter').setValue('s1')
    await wrapper.get('#client-mine').setValue(true)
    await wrapper.get('#client-archived').setValue(true)
    await wrapper.get('form[role="search"]').trigger('submit')
    await flushPromises()

    expect(clientsApi.listClients).toHaveBeenLastCalledWith({
      q: 'banque',
      sector_id: 's1',
      mine: true,
      include_archived: true,
    })
  })

  it('ne charge les responsables qu’à l’ouverture du formulaire d’un nouveau client', async () => {
    const { wrapper } = await mountPage()
    expect(clientsApi.listClientOwners).not.toHaveBeenCalled()

    await wrapper.get('button.new-client').trigger('click')
    await flushPromises()
    expect(clientsApi.listClientOwners).toHaveBeenCalledTimes(1)
  })

  it('garde le formulaire fermé quand les responsables ne se chargent pas', async () => {
    vi.mocked(clientsApi.listClientOwners).mockRejectedValue(
      new ApiError('INTERNAL_ERROR', 500, 'Erreur inattendue.'),
    )
    const { wrapper } = await mountPage()
    await wrapper.get('button.new-client').trigger('click')
    await flushPromises()
    expect(wrapper.find('form.client-form').exists()).toBe(false)
    expect(wrapper.get('output').text()).toBe('Une erreur inattendue est survenue.')
  })

  it('charge les clients par pages et annonce leur nombre total', async () => {
    vi.mocked(clientsApi.listClients)
      .mockResolvedValueOnce({ items: [CLIENTS[0]!], total: 2 })
      .mockResolvedValueOnce({ items: [CLIENTS[1]!], total: 2 })
    const { wrapper } = await mountPage()
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.text()).toContain('2 clients')

    await wrapper.get('button.more').trigger('click')
    await flushPromises()

    expect(clientsApi.listClients).toHaveBeenLastCalledWith({ offset: 1 })
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.find('button.more').exists()).toBe(false)
  })

  it('une page lente d’une recherche périmée ne remplace pas la liste', async () => {
    let release: ((page: clientsApi.ClientPage) => void) | undefined
    vi.mocked(clientsApi.listClients)
      .mockResolvedValueOnce({ items: [], total: 0 })
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
      .mockResolvedValueOnce({ items: [CLIENTS[0]!], total: 1 })
    const { wrapper } = await mountPage()

    await wrapper.get('#client-mine').setValue(true)
    await wrapper.get('#client-archived').setValue(true)
    await flushPromises()
    release?.({ items: CLIENTS, total: 2 })
    await flushPromises()

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })

  it('annonce l’absence de client', async () => {
    vi.mocked(clientsApi.listClients).mockResolvedValue({ items: [], total: 0 })
    const { wrapper } = await mountPage()
    expect(wrapper.text()).toContain('Aucun client trouvé.')
    expect(wrapper.text()).toContain('0 client')
  })

  it('affiche l’erreur du serveur sans casser la page', async () => {
    vi.mocked(clientsApi.listClients).mockRejectedValue(
      new ApiError('INTERNAL_ERROR', 500, 'Erreur inattendue.'),
    )
    const { wrapper } = await mountPage()
    expect(wrapper.get('output').text()).toBe('Une erreur inattendue est survenue.')
  })

  it('crée un client puis ouvre sa fiche', async () => {
    vi.mocked(clientsApi.createClient).mockResolvedValue({ id: 'c9' } as Client)
    const { wrapper, router } = await mountPage()
    expect(wrapper.find('form.client-form').exists()).toBe(false)

    await wrapper.get('button.new-client').trigger('click')
    await flushPromises()
    expect((wrapper.get('#client-owner').element as HTMLSelectElement).value).toBe('u1')
    await wrapper.get('#client-name').setValue('Nouveau Client')
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(clientsApi.createClient).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Nouveau Client', owner_id: 'u1' }),
    )
    expect(router.currentRoute.value.fullPath).toBe('/clients/c9')
  })

  it('garde le formulaire ouvert et affiche l’erreur d’un nom déjà pris', async () => {
    vi.mocked(clientsApi.createClient).mockRejectedValue(
      new ApiError(
        'CLIENT_DUPLICATE',
        409,
        'Un client porte déjà ce nom (il est peut-être archivé).',
      ),
    )
    const { wrapper, router } = await mountPage()
    await wrapper.get('button.new-client').trigger('click')
    await flushPromises()
    await wrapper.get('#client-name').setValue('Banque Ouest')
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('output').text()).toContain('porte déjà ce nom')
    expect(wrapper.find('form.client-form').exists()).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/clients')
  })

  it('referme le formulaire d’un nouveau client', async () => {
    const { wrapper } = await mountPage()
    await wrapper.get('button.new-client').trigger('click')
    await flushPromises()
    await wrapper.get('form.client-form button[type="button"]').trigger('click')
    expect(wrapper.find('form.client-form').exists()).toBe(false)
  })
})
