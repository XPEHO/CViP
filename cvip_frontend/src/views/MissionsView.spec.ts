import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Capability } from '@/api/auth/auth.api'
import * as clientsApi from '@/api/clients/clients.api'
import { ApiError } from '@/api/core/api-error'
import * as missionsApi from '@/api/missions/missions.api'
import type { DeclaredMission } from '@/api/missions/missions.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { Project, ProjectSummary } from '@/api/projects/projects.api'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import MissionsView from './MissionsView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/missions/missions.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const DECLARED: DeclaredMission = {
  id: 'e1',
  consultant_id: 'k1',
  consultant_name: 'Camille Exemple',
  client_id: null,
  client_name: 'Client libre',
  project_name: 'Socle',
  role: 'Testeuse',
  start_on: '2026-09-01',
}

/** Project of the list. */
const project = (id: string, values: Partial<ProjectSummary> = {}) =>
  ({
    id,
    name: `Projet ${id}`,
    client_id: 'cl1',
    client_name: 'Banque Ouest',
    status: 'ongoing',
    ...values,
  }) as ProjectSummary

/** Mounts the page for a user with these rights. */
async function mountPage(capabilities: Capability[] = ['readMissions', 'manageProjects']) {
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
    routes: [
      { path: '/missions', name: RouteName.Missions, component: stub },
      { path: '/projets/:id', name: RouteName.Project, component: stub },
      { path: '/consultants/:id', name: RouteName.ConsultantVersions, component: stub },
    ],
  })
  await router.push('/missions')
  const wrapper = mount(MissionsView, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  await flushPromises()
  /** Clicks the button with this visible or accessible name. */
  const click = async (name: string) => {
    await wrapper
      .findAll('button')
      .find((b) => b.attributes('aria-label') === name || b.text() === name)!
      .trigger('click')
    await flushPromises()
  }
  return { wrapper, router, click }
}

enableAutoUnmount(afterEach)

describe('MissionsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T10:00:00') })
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue({
      consultants: [
        { id: 'k1', name: 'Camille Exemple', job_title: 'Testeuse' },
        { id: 'k2', name: 'Hugo Fictif', job_title: null },
      ],
      missions: [
        {
          id: 'm1',
          consultant_id: 'k1',
          project_id: 'j1',
          project_name: 'Portail',
          client_id: 'cl1',
          client_name: 'Banque Ouest',
          role: 'Dev',
          start_on: '2026-01-01',
          planned_end_on: '2027-01-31',
          actual_end_on: null,
          status: 'ongoing',
        },
      ],
    })
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([])
    vi.mocked(clientsApi.listClientNames).mockResolvedValue([
      { id: 'cl1', name: 'Banque Ouest', cv_name: 'Banque Ouest' },
    ])
    vi.mocked(projectsApi.listAllProjects).mockResolvedValue([
      project('j2', { status: 'ended' }),
      project('j1'),
    ])
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('dit ce que chaque couleur veut dire, avec le délai choisi', async () => {
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue({ consultants: [], missions: [] })
    const { wrapper } = await mountPage()
    const legend = () => wrapper.findAll('ul[aria-label="Couleurs"] li').map((item) => item.text())

    expect(legend()).toEqual([
      'En cours ou à venir',
      'Se termine dans les 8 semaines',
      'Disponible, sans mission',
    ])
    await wrapper.find('#mission-weeks').setValue(4)
    expect(legend()[1]).toBe('Se termine dans les 4 semaines')
  })

  it('montre qui est en mission, jusqu’à quand, et change de regroupement', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.get('.page-header__subtitle').text()).toBe(
      '1 sans mission. 1 mission se termine dans les 8 semaines.',
    )
    expect(wrapper.findAll('tbody th a').map((a) => a.text())).toEqual([
      'Hugo Fictif',
      'Camille Exemple',
    ])
    expect(wrapper.get('a.tone-soon').attributes('href')).toBe('/projets/j1')
    expect(wrapper.get('a.tone-free').attributes('href')).toBe('/consultants/k2')

    await wrapper.get('#mission-weeks').setValue('4')
    expect(wrapper.get('.page-header__subtitle').text()).toContain('0 mission se termine')
    expect(wrapper.find('.bar.tone-soon').exists()).toBe(false)

    await wrapper.get('input[value="client"]').setValue(true)
    expect(wrapper.get('tbody th').text()).toContain('Banque Ouest')
    expect(wrapper.get('tbody th').text()).toContain('Camille Exemple')
  })

  it('le manager lit les missions sans rien y écrire', async () => {
    const { wrapper } = await mountPage(['readMissions'])

    expect(wrapper.text()).not.toContain('Affecter un consultant')
    expect(wrapper.find('a.tone-soon').exists()).toBe(false)
    expect(wrapper.get('span.bar.tone-soon').text()).toContain('Portail, Banque Ouest')
    expect(missionsApi.listDeclaredMissions).not.toHaveBeenCalled()
  })

  it('affecte un consultant à un projet en cours, puis ouvre le projet', async () => {
    vi.mocked(missionsApi.createMission).mockResolvedValue({ id: 'j1' } as Project)
    const { wrapper, router, click } = await mountPage()
    await click('Affecter un consultant')

    expect(wrapper.findAll('#mission-project option').map((o) => o.text())).toEqual([
      'Choisir un projet',
      'Projet j1, Banque Ouest',
    ])
    await wrapper.get('#mission-consultant').setValue('k1')
    expect(wrapper.get('.availability').text()).toBe('Libre le 31/01/2027')
    await wrapper.get('#mission-project').setValue('j1')
    await wrapper.get('#mission-role').setValue('Dev')
    await wrapper.get('#mission-form').trigger('submit')
    await flushPromises()

    expect(missionsApi.createMission).toHaveBeenCalledWith('j1', {
      consultant_id: 'k1',
      role: 'Dev',
      occupancy: 100,
      start_on: '2026-12-16',
      planned_end_on: null,
      actual_end_on: null,
    })
    expect(router.currentRoute.value.fullPath).toBe('/projets/j1')
    expect(useToast().current.value?.text).toBe('Mission enregistrée')
  })

  it('crée la mission d’un consultant, avec un client et un projet nouveaux', async () => {
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([DECLARED])
    vi.mocked(missionsApi.createDeclaredMission).mockResolvedValue({ id: 'j9' } as Project)
    const { wrapper, router, click } = await mountPage()
    expect(wrapper.text()).toContain(
      'Camille Exemple a ajouté une mission en cours chez Client libre',
    )
    expect(wrapper.text()).toContain('Testeuse, depuis 09/2026.')

    await click('Créer la mission de Camille Exemple chez Client libre')
    expect(wrapper.text()).toContain('Ce client sera créé avec ce seul nom')
    expect(wrapper.get<HTMLInputElement>('#declared-project-name').element.value).toBe('Socle')
    await wrapper.get('#declared-mission-form').trigger('submit')
    await flushPromises()

    expect(missionsApi.createDeclaredMission).toHaveBeenCalledWith('e1', {
      client_id: null,
      project_id: null,
      project_name: 'Socle',
      role: 'Testeuse',
      occupancy: 100,
      start_on: '2026-09-01',
      planned_end_on: null,
    })
    expect(router.currentRoute.value.fullPath).toBe('/projets/j9')
    expect(useToast().current.value?.text).toBe('Mission créée et reliée au CV du consultant')
  })

  it('propose le client connu et son projet en cours, les terminés en dernier', async () => {
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([
      { ...DECLARED, client_name: 'banque ouest', project_name: null },
    ])
    const { wrapper, click } = await mountPage()
    await click('Créer la mission de Camille Exemple chez banque ouest')

    expect(wrapper.get<HTMLSelectElement>('#declared-client').element.value).toBe('cl1')
    expect(wrapper.get<HTMLSelectElement>('#declared-project').element.value).toBe('j1')
    expect(wrapper.findAll('#declared-project option').map((o) => o.text())).toEqual([
      'Projet j1',
      'Projet j2 (terminé)',
      'Nouveau projet',
    ])
    expect(wrapper.text()).not.toContain('Nouveau client')
  })

  it('ignore une mission, avec de quoi annuler', async () => {
    vi.mocked(missionsApi.listDeclaredMissions)
      .mockResolvedValueOnce([DECLARED])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([DECLARED])
    const { wrapper, click } = await mountPage()
    await click('Ignorer la mission de Camille Exemple chez Client libre')

    expect(missionsApi.dismissDeclaredMission).toHaveBeenCalledWith('e1', true)
    expect(wrapper.text()).not.toContain('À traiter')
    await useToast().current.value?.undo?.()
    await flushPromises()
    expect(missionsApi.dismissDeclaredMission).toHaveBeenLastCalledWith('e1', false)
    expect(wrapper.text()).toContain('À traiter')
  })

  it('relit la liste quand la mission a été traitée ailleurs', async () => {
    vi.mocked(missionsApi.listDeclaredMissions)
      .mockResolvedValueOnce([DECLARED])
      .mockResolvedValueOnce([])
    vi.mocked(missionsApi.createDeclaredMission).mockRejectedValue(
      new ApiError('MISSION_NOT_FOUND', 404, 'Mission introuvable'),
    )
    const { wrapper, click } = await mountPage()
    await click('Créer la mission de Camille Exemple chez Client libre')
    await wrapper.get('#declared-mission-form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('#declared-mission-form').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('À traiter')
    expect(wrapper.find('.message--error').exists()).toBe(true)
  })
})
