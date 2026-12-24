import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ApiError } from '@/api/core/api-error'
import * as clientsApi from '@/api/clients/clients.api'
import type { Capability } from '@/api/auth/auth.api'
import type { Client } from '@/api/clients/clients.api'
import * as projectsApi from '@/api/projects/projects.api'
import * as sharesApi from '@/api/shares/shares.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ClientView from './ClientView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/shares/shares.api')
vi.mock('@/api/referentials/sectors.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Fictitious client sheet with two contacts. */
function client(values: Partial<Client> = {}): Client {
  return {
    id: 'c1',
    name: 'Banque Ouest',
    siret: '12345678900012',
    sector_id: 's1',
    sector_name: 'Banque et assurance',
    address: '1 rue Exemple',
    postal_code: '44000',
    city: 'Nantes',
    country: 'France',
    email_domain: 'banque-ouest.example',
    citation_rule: 'citable',
    anonymized_label: null,
    owner_id: 'u1',
    owner_name: 'Sophie Exemple',
    archived_at: null,
    created_at: '2026-01-01T00:00:00Z',
    contacts: [
      {
        id: 'p1',
        name: 'Alex Exemple',
        job_title: 'Responsable achats',
        email: 'alex@banque-ouest.example',
        phone: '+33 1 23 45 67 89',
      },
      { id: 'p2', name: 'Sam Fictif', job_title: null, email: null, phone: null },
    ],
    ...values,
  }
}

/** Mounts the sheet of the client `c1`. */
async function mountPage(
  sheet: Client = client(),
  capabilities: Capability[] = ['manageClients', 'manageProjects'],
) {
  vi.mocked(clientsApi.getClient).mockResolvedValue(sheet)
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'sophie@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities,
  }
  const stub = { template: '<p>liste</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/clients', name: RouteName.Clients, component: stub },
      { path: '/projets', name: RouteName.Projects, component: stub },
      { path: '/projets/:id', name: RouteName.Project, component: stub },
      { path: '/clients/:id', name: RouteName.Client, component: ClientView, props: true },
      { path: '/consultants/:id', name: RouteName.ConsultantVersions, component: stub },
      { path: '/versions/:id', name: RouteName.Version, component: stub },
    ],
  })
  await router.push('/clients/c1')
  await router.isReady()
  const wrapper = mount(ClientView, {
    props: { id: 'c1' },
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

type Page = Awaited<ReturnType<typeof mountPage>>

/** Button of the page by its visible text. */
const buttonLabelled = (wrapper: Page, label: string) =>
  wrapper.findAll('button').find((button) => button.text() === label)

/** Shows a part of the sheet. */
const show = (wrapper: Page, part: 'contacts' | 'shares' | 'account') =>
  wrapper.get(`input[type=radio][value=${part}]`).setValue()

/** Confirms the window that is open. */
async function confirm(wrapper: Page) {
  await wrapper.get('dialog[open] .btn--destructive').trigger('click')
  await flushPromises()
}

/** Archives the client through the menu of the sheet. */
async function archive(wrapper: Page) {
  await wrapper.get('button[aria-label="Autres actions"]').trigger('click')
  await flushPromises()
  await wrapper.get('[role=menuitem]').trigger('click')
  await confirm(wrapper)
}

describe('ClientView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(clientsApi.listClientOwners).mockResolvedValue([{ id: 'u1', name: 'Sophie Exemple' }])
    vi.mocked(sectorsApi.listActiveSectors).mockResolvedValue([])
    vi.mocked(projectsApi.listProjects).mockResolvedValue({ items: [], total: 0 })
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([])
  })

  it('affiche le compte du client et sa règle de citation', async () => {
    const wrapper = await mountPage()
    expect(wrapper.get('h2').text()).toBe('Banque Ouest')
    expect(wrapper.text()).toContain('Banque et assurance, Nantes')
    expect(wrapper.text()).toContain('Sur les CV : le nom du client est affiché.')
    await show(wrapper, 'account')
    const account = wrapper.get('.account').text()
    expect(account).toContain('Sophie Exemple')
    expect(account).toContain('123 456 789 00012')
    expect(account).toContain('1 rue Exemple, 44000 Nantes, France')
    expect(account).toContain('banque-ouest.example')
  })

  it('liste les contacts avec leurs coordonnées', async () => {
    const wrapper = await mountPage()
    await show(wrapper, 'contacts')
    const contacts = wrapper.findAll('.contact-list li')
    expect(contacts).toHaveLength(2)
    expect(contacts[0]!.text()).toContain('Responsable achats')
    expect(contacts[0]!.get('a[href="mailto:alex@banque-ouest.example"]').text()).toBe(
      'alex@banque-ouest.example',
    )
    expect(contacts[0]!.get('a[href^="tel:"]').text()).toBe('+33 1 23 45 67 89')
  })

  it('liste les projets du client avec leurs consultants', async () => {
    vi.mocked(projectsApi.listProjects).mockResolvedValue({
      items: [
        {
          id: 'j1',
          name: 'Refonte du portail',
          client_id: 'c1',
          client_name: 'Banque Ouest',
          start_on: '2026-02-01',
          end_on: null,
          status: 'ongoing',
          consultant_count: 1,
          consultants: [{ id: 'k1', name: 'Camille Exemple' }],
          skills: [],
        },
      ],
      total: 60,
    })
    const wrapper = await mountPage()
    expect(projectsApi.listProjects).toHaveBeenCalledWith({ client_id: 'c1' })
    const section = wrapper.get('.projects')
    expect(section.get('a[href="/projets/j1"]').text()).toBe('Refonte du portail')
    expect(section.get('a[href="/consultants/k1"]').text()).toBe('Camille Exemple')
    expect(section.text()).toContain('01/02/2026 – sans date de fin')
    expect(wrapper.get('a[href="/projets?client=c1"]').text()).toBe('Voir les 60 projets')
  })

  it('demande un nouveau projet pour ce client, sauf archivé', async () => {
    const wrapper = await mountPage()
    await buttonLabelled(wrapper, 'Créer un projet')!.trigger('click')
    expect(wrapper.emitted('createProject')).toEqual([['c1']])
    const archived = await mountPage(client({ archived_at: '2026-06-01T00:00:00Z' }))
    expect(buttonLabelled(archived, 'Créer un projet')).toBeUndefined()
  })

  it('montre les CV partagés avec ce client', async () => {
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([
      {
        id: 's1',
        expires_at: '2026-01-01T12:00:00Z',
        allow_download: false,
        revoked_at: null,
        created_at: '2025-12-01T12:00:00Z',
        recipients: [],
        version: { id: 'v1', name: 'Appel d’offres', status: 'sent' },
        consultant: { id: 'k1', first_name: 'Camille', last_name: 'Exemple' },
        client: { id: 'c1', name: 'Banque Ouest' },
      },
    ])
    const wrapper = await mountPage(client(), ['manageClients', 'writeVersions'])
    expect(sharesApi.listAllShares).toHaveBeenCalledWith({ client_id: 'c1', include_ended: true })
    await show(wrapper, 'shares')
    const shared = wrapper.get('.shares li').text()
    expect(shared).toContain('Camille Exemple')
    expect(shared).toContain('Terminé')
  })

  it('modifie la fiche dans une fenêtre', async () => {
    vi.mocked(clientsApi.updateClient).mockResolvedValue(client({ city: 'Lille' }))
    const wrapper = await mountPage()
    expect(clientsApi.listClientOwners).not.toHaveBeenCalled()
    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await flushPromises()
    await wrapper.get('#client-city').setValue('Lille')
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(clientsApi.updateClient).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ city: 'Lille', owner_id: 'u1' }),
    )
    expect(wrapper.find('form.client-form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Banque et assurance, Lille')
    expect(wrapper.emitted('changed')).toHaveLength(1)
  })

  it('ajoute un contact', async () => {
    vi.mocked(clientsApi.addClientContact).mockResolvedValue({
      id: 'p3',
      name: 'Robin Exemple',
      job_title: null,
      email: null,
      phone: null,
    })
    const wrapper = await mountPage()
    await show(wrapper, 'contacts')
    await buttonLabelled(wrapper, 'Ajouter un contact')!.trigger('click')
    await wrapper.get('#contact-name').setValue('Robin Exemple')
    await wrapper.get('form.contact-form').trigger('submit')
    await flushPromises()

    expect(clientsApi.addClientContact).toHaveBeenCalledWith('c1', {
      name: 'Robin Exemple',
      job_title: null,
      email: null,
      phone: null,
    })
    expect(wrapper.findAll('.contact-list li')).toHaveLength(3)
  })

  it('supprime un contact depuis sa fenêtre, après confirmation', async () => {
    vi.mocked(clientsApi.removeClientContact).mockResolvedValue()
    const wrapper = await mountPage()
    await show(wrapper, 'contacts')
    await wrapper.get('button[aria-label="Modifier Sam Fictif"]').trigger('click')
    await buttonLabelled(wrapper, 'Supprimer ce contact')!.trigger('click')
    expect(clientsApi.removeClientContact).not.toHaveBeenCalled()
    await confirm(wrapper)

    expect(clientsApi.removeClientContact).toHaveBeenCalledWith('c1', 'p2')
    expect(wrapper.findAll('.contact-list li')).toHaveLength(1)
  })

  it('archive le client après confirmation puis le restaure', async () => {
    vi.mocked(clientsApi.archiveClient).mockResolvedValue(
      client({ archived_at: '2026-06-01T00:00:00Z' }),
    )
    vi.mocked(clientsApi.restoreClient).mockResolvedValue(client())
    const wrapper = await mountPage()

    await archive(wrapper)
    expect(clientsApi.archiveClient).toHaveBeenCalledWith('c1')
    expect(wrapper.text()).toContain('Archivé')
    expect(buttonLabelled(wrapper, 'Modifier')).toBeUndefined()

    await buttonLabelled(wrapper, 'Restaurer')!.trigger('click')
    await flushPromises()
    expect(clientsApi.restoreClient).toHaveBeenCalledWith('c1')
    expect(buttonLabelled(wrapper, 'Modifier')).toBeDefined()
  })

  it('affiche l’erreur d’un client introuvable', async () => {
    vi.mocked(clientsApi.getClient).mockRejectedValue(
      new ApiError('CLIENT_NOT_FOUND', 404, 'Client introuvable.'),
    )
    const wrapper = mount(ClientView, {
      props: { id: 'c1' },
      global: {
        plugins: [createPinia(), createRouter({ history: createMemoryHistory(), routes: [] })],
      },
    })
    await flushPromises()
    expect(wrapper.get('output').text()).toBe('Client introuvable.')
    expect(wrapper.find('h2').exists()).toBe(false)
  })

  it('relit la fiche quand le serveur la dit archivée entre-temps', async () => {
    vi.mocked(clientsApi.updateClient).mockRejectedValue(
      new ApiError('CLIENT_ARCHIVED', 409, 'Ce client est archivé.'),
    )
    const wrapper = await mountPage()
    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await flushPromises()
    vi.mocked(clientsApi.getClient).mockResolvedValue(
      client({ archived_at: '2026-06-01T00:00:00Z' }),
    )
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('output').text()).toContain('Ce client est archivé.')
    expect(wrapper.find('form.client-form').exists()).toBe(false)
    expect(buttonLabelled(wrapper, 'Restaurer')).toBeDefined()
  })

  it('garde la fenêtre ouverte sur une modification refusée', async () => {
    vi.mocked(clientsApi.updateClient).mockRejectedValue(
      new ApiError('CLIENT_DUPLICATE', 409, 'Un client porte déjà ce SIRET.'),
    )
    const wrapper = await mountPage()
    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await flushPromises()
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('dialog[open] [role=alert]').text()).toContain('porte déjà ce SIRET')
  })

  it('n’agit jamais sur le client suivant tant que sa fiche n’est pas lue', async () => {
    const wrapper = await mountPage()
    let answer: (sheet: Client) => void = () => undefined
    vi.mocked(clientsApi.getClient).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    let owners: () => void = () => undefined
    vi.mocked(clientsApi.listClientOwners).mockReturnValue(
      new Promise((resolve) => {
        owners = () => resolve([])
      }),
    )
    // Asked on the first sheet, its choices still loading when the reader leaves it.
    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await wrapper.setProps({ id: 'c2' })
    expect(wrapper.get('.sheet').attributes('inert')).toBeDefined()
    owners()
    await flushPromises()
    expect(wrapper.find('form.client-form').exists()).toBe(false)

    vi.mocked(clientsApi.archiveClient).mockResolvedValue(client())
    await archive(wrapper)
    expect(clientsApi.archiveClient).toHaveBeenCalledWith('c1')

    answer(client({ id: 'c2', name: 'Transports Fictifs' }))
    await flushPromises()
    expect(wrapper.get('h2').text()).toBe('Transports Fictifs')
    expect(wrapper.get('.sheet').attributes('inert')).toBeUndefined()
  })

  it('garde la fiche à l’écran quand ses projets ou ses partages ne se lisent pas', async () => {
    vi.mocked(projectsApi.listProjects).mockRejectedValue(
      new ApiError('INTERNAL_ERROR', 500, 'Erreur inattendue.'),
    )
    const wrapper = await mountPage(client(), ['manageClients', 'manageProjects', 'writeVersions'])
    expect(wrapper.get('h2').text()).toBe('Banque Ouest')
    expect(wrapper.get('output').text()).toBe('Une erreur inattendue est survenue.')
    expect(wrapper.text()).toContain('Les projets n’ont pas pu être chargés.')
    await show(wrapper, 'shares')
    expect(wrapper.text()).toContain('Aucun CV partagé avec ce client.')
  })
})
