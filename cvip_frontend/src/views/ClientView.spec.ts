import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ApiError } from '@/api/core/api-error'
import * as clientsApi from '@/api/clients/clients.api'
import type { Capability } from '@/api/auth/auth.api'
import type { Client } from '@/api/clients/clients.api'
import * as projectsApi from '@/api/projects/projects.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ClientView from './ClientView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/projects/projects.api')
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

/** Button of the page by its visible text. */
const buttonLabelled = (wrapper: Awaited<ReturnType<typeof mountPage>>, label: string) =>
  wrapper.findAll('button').find((button) => button.text() === label)

describe('ClientView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(clientsApi.listClientOwners).mockResolvedValue([{ id: 'u1', name: 'Sophie Exemple' }])
    vi.mocked(sectorsApi.listActiveSectors).mockResolvedValue([])
    vi.mocked(projectsApi.listProjects).mockResolvedValue({ items: [], total: 0 })
  })

  it('affiche le compte du client : raison sociale, SIRET, adresse, domaine et responsable', async () => {
    const wrapper = await mountPage()
    expect(wrapper.get('h1').text()).toBe('Banque Ouest')
    const account = wrapper.get('.account').text()
    expect(account).toContain('Sophie Exemple')
    expect(account).toContain('123 456 789 00012')
    expect(account).toContain('1 rue Exemple')
    expect(account).toContain('44000 Nantes')
    expect(account).toContain('France')
    expect(account).toContain('banque-ouest.example')
    expect(wrapper.text()).toContain('Banque et assurance')
  })

  it('marque « Non renseigné » ce qui manque', async () => {
    const wrapper = await mountPage(
      client({
        siret: null,
        address: null,
        postal_code: null,
        city: null,
        country: null,
        email_domain: null,
      }),
    )
    expect(
      wrapper
        .get('.account')
        .text()
        .match(/Non renseigné/g),
    ).toHaveLength(3)
  })

  it('liste les contacts avec leurs coordonnées', async () => {
    const wrapper = await mountPage()
    const contacts = wrapper.findAll('.contacts li')
    expect(contacts).toHaveLength(2)
    expect(contacts[0]!.text()).toContain('Alex Exemple')
    expect(contacts[0]!.text()).toContain('Responsable achats')
    expect(contacts[0]!.get('a[href="mailto:alex@banque-ouest.example"]').text()).toBe(
      'alex@banque-ouest.example',
    )
    expect(contacts[0]!.get('a[href^="tel:"]').text()).toBe('+33 1 23 45 67 89')
    expect(contacts[1]!.text()).toContain('Sam Fictif')
  })

  it('annonce l’absence de contact', async () => {
    const wrapper = await mountPage(client({ contacts: [] }))
    expect(wrapper.text()).toContain('Aucun contact.')
  })

  it('liste les projets du client et propose d’en créer un', async () => {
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
          consultant_count: 2,
          skills: [],
        },
      ],
      total: 60,
    })
    const wrapper = await mountPage()
    expect(projectsApi.listProjects).toHaveBeenCalledWith({ client_id: 'c1' })
    const section = wrapper.get('.projects')
    expect(section.get('a[href="/projets/j1"]').text()).toBe('Refonte du portail')
    expect(section.text()).toContain('À partir du 01/02/2026 · 2 consultants')
    expect(section.get('a[href="/projets?client=c1&nouveau=1"]').text()).toBe('Créer un projet')
    expect(section.get('a[href="/projets?client=c1"]').text()).toBe('Voir les 60 projets')
  })

  it('ne propose pas de projet sur un client archivé, ni de projets sans le droit', async () => {
    const archived = await mountPage(client({ archived_at: '2026-06-01T00:00:00Z' }))
    expect(archived.get('.projects').text()).not.toContain('Créer un projet')
    vi.mocked(projectsApi.listProjects).mockClear()
    const withoutRight = await mountPage(client(), ['manageClients'])
    expect(withoutRight.find('.projects').exists()).toBe(false)
    expect(projectsApi.listProjects).not.toHaveBeenCalled()
  })

  it('modifie la fiche puis la réaffiche', async () => {
    vi.mocked(clientsApi.updateClient).mockResolvedValue(client({ city: 'Lille' }))
    const wrapper = await mountPage()
    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await flushPromises()
    await wrapper.get('#client-city').setValue('Lille')
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()

    expect(clientsApi.updateClient).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ name: 'Banque Ouest', city: 'Lille', owner_id: 'u1' }),
    )
    expect(wrapper.find('form.client-form').exists()).toBe(false)
    expect(wrapper.get('.account').text()).toContain('Lille')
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
    expect(wrapper.findAll('.contacts li')).toHaveLength(3)
  })

  it('modifie un contact', async () => {
    vi.mocked(clientsApi.updateClientContact).mockResolvedValue({
      id: 'p1',
      name: 'Alex Exemple',
      job_title: 'DSI',
      email: 'alex@banque-ouest.example',
      phone: null,
    })
    const wrapper = await mountPage()
    await wrapper.get('button[aria-label="Modifier Alex Exemple"]').trigger('click')
    await wrapper.get('#contact-job-title').setValue('DSI')
    await wrapper.get('#contact-phone').setValue('')
    await wrapper.get('form.contact-form').trigger('submit')
    await flushPromises()

    expect(clientsApi.updateClientContact).toHaveBeenCalledWith('c1', 'p1', {
      name: 'Alex Exemple',
      job_title: 'DSI',
      email: 'alex@banque-ouest.example',
      phone: null,
    })
    expect(wrapper.findAll('.contacts li')[0]!.text()).toContain('DSI')
  })

  it('supprime un contact après confirmation', async () => {
    vi.mocked(clientsApi.removeClientContact).mockResolvedValue()
    const wrapper = await mountPage()
    await wrapper.get('button[aria-label="Supprimer Sam Fictif"]').trigger('click')
    expect(clientsApi.removeClientContact).not.toHaveBeenCalled()
    await wrapper.get('dialog .btn--destructive').trigger('click')
    await flushPromises()

    expect(clientsApi.removeClientContact).toHaveBeenCalledWith('c1', 'p2')
    expect(wrapper.findAll('.contacts li')).toHaveLength(1)
  })

  it('archive le client puis le restaure', async () => {
    vi.mocked(clientsApi.archiveClient).mockResolvedValue(
      client({ archived_at: '2026-06-01T00:00:00Z' }),
    )
    vi.mocked(clientsApi.restoreClient).mockResolvedValue(client())
    const wrapper = await mountPage()

    await buttonLabelled(wrapper, 'Archiver')!.trigger('click')
    await flushPromises()
    expect(clientsApi.archiveClient).toHaveBeenCalledWith('c1')
    expect(wrapper.text()).toContain('Ce client est archivé')
    expect(buttonLabelled(wrapper, 'Modifier')).toBeUndefined()
    expect(buttonLabelled(wrapper, 'Ajouter un contact')).toBeUndefined()
    expect(wrapper.find('button[aria-label="Supprimer Sam Fictif"]').exists()).toBe(false)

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
    expect(wrapper.find('h1').exists()).toBe(false)
  })

  it('ne charge les secteurs et les responsables qu’à l’ouverture du formulaire', async () => {
    const wrapper = await mountPage()
    expect(clientsApi.listClientOwners).not.toHaveBeenCalled()
    expect(sectorsApi.listActiveSectors).not.toHaveBeenCalled()

    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await flushPromises()
    expect(clientsApi.listClientOwners).toHaveBeenCalledTimes(1)
    expect(sectorsApi.listActiveSectors).toHaveBeenCalledTimes(1)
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
    expect(buttonLabelled(wrapper, 'Modifier')).toBeUndefined()
  })

  it('retire la fiche quand le serveur ne connaît plus le client', async () => {
    vi.mocked(clientsApi.removeClientContact).mockRejectedValue(
      new ApiError('CLIENT_NOT_FOUND', 404, 'Client introuvable.'),
    )
    const wrapper = await mountPage()
    await wrapper.get('button[aria-label="Supprimer Sam Fictif"]').trigger('click')
    await wrapper.get('dialog .btn--destructive').trigger('click')
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Client introuvable.')
    expect(wrapper.find('h1').exists()).toBe(false)
  })

  it('affiche l’erreur d’une modification refusée et garde le formulaire', async () => {
    vi.mocked(clientsApi.updateClient).mockRejectedValue(
      new ApiError(
        'CLIENT_DUPLICATE',
        409,
        'Un client porte déjà ce SIRET (il est peut-être archivé).',
      ),
    )
    const wrapper = await mountPage()
    await buttonLabelled(wrapper, 'Modifier')!.trigger('click')
    await flushPromises()
    await wrapper.get('form.client-form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('output').text()).toContain('porte déjà ce SIRET')
    expect(wrapper.find('form.client-form').exists()).toBe(true)
  })
})
