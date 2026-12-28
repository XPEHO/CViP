import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as clientsApi from '@/api/clients/clients.api'
import { ApiError } from '@/api/core/api-error'
import * as cvApi from '@/api/cv/cv.api'
import * as missionsApi from '@/api/missions/missions.api'
import type { DeclaredMission } from '@/api/missions/missions.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { Project, ProjectSummary } from '@/api/projects/projects.api'
import * as sharesApi from '@/api/shares/shares.api'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import HomeView from './HomeView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/cv/cv.api')
vi.mock('@/api/missions/missions.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/shares/shares.api')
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

/** Title of the task of a declared mission at this client. */
const titleAt = (client: string) => `Camille Exemple a ajouté une mission en cours chez ${client}`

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

/** Mounts the home page of a commercial. */
async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'victor@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities: ['readMissions', 'manageProjects'],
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
  const wrapper = mount(HomeView, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  await flushPromises()
  /** Clicks the button with this accessible name. */
  const click = async (name: string) => {
    await wrapper
      .findAll('button')
      .find((button) => button.attributes('aria-label') === name)!
      .trigger('click')
    await flushPromises()
  }
  return { wrapper, router, click }
}

enableAutoUnmount(afterEach)

describe('HomeView, mission ajoutée par un consultant', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([])
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([])
    vi.mocked(sharesApi.listLockedLinks).mockResolvedValue([])
    vi.mocked(cvApi.listCurrentVersions).mockResolvedValue([])
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue({ consultants: [], missions: [] })
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([DECLARED])
    vi.mocked(clientsApi.listClientNames).mockResolvedValue([
      { id: 'cl1', name: 'Banque Ouest', cv_name: 'Banque Ouest' },
    ])
    vi.mocked(projectsApi.listAllProjects).mockResolvedValue([
      project('j2', { status: 'ended' }),
      project('j1'),
    ])
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('la crée avec un client et un projet nouveaux, sans quitter l’accueil', async () => {
    vi.mocked(missionsApi.createDeclaredMission).mockResolvedValue({ id: 'j9' } as Project)
    const { wrapper, router, click } = await mountPage()

    await click(`Créer la mission : ${titleAt('Client libre')}`)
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
    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(useToast().current.value?.text).toBe('Mission créée et reliée au CV du consultant')
  })

  it('propose le client connu et son projet en cours, les terminés en dernier', async () => {
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([
      { ...DECLARED, client_name: 'banque ouest', project_name: null },
    ])
    const { wrapper, click } = await mountPage()

    await click(`Créer la mission : ${titleAt('banque ouest')}`)

    expect(wrapper.get<HTMLSelectElement>('#declared-client').element.value).toBe('cl1')
    expect(wrapper.get<HTMLSelectElement>('#declared-project').element.value).toBe('j1')
    expect(wrapper.findAll('#declared-project option').map((o) => o.text())).toEqual([
      'Projet j1',
      'Projet j2 (terminé)',
      'Nouveau projet',
    ])
    expect(wrapper.text()).not.toContain('Nouveau client')
  })

  it('l’ignore, avec de quoi annuler', async () => {
    vi.mocked(missionsApi.listDeclaredMissions)
      .mockResolvedValueOnce([DECLARED])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([DECLARED])
    const { wrapper, click } = await mountPage()

    await click(`Ignorer : ${titleAt('Client libre')}`)

    expect(missionsApi.dismissDeclaredMission).toHaveBeenCalledWith('e1', true)
    expect(wrapper.text()).not.toContain(titleAt('Client libre'))
    await useToast().current.value?.undo?.()
    await flushPromises()
    expect(missionsApi.dismissDeclaredMission).toHaveBeenLastCalledWith('e1', false)
    expect(wrapper.text()).toContain(titleAt('Client libre'))
  })

  it('relit la liste quand la mission a été traitée ailleurs', async () => {
    vi.mocked(missionsApi.listDeclaredMissions)
      .mockResolvedValueOnce([DECLARED])
      .mockResolvedValueOnce([])
    vi.mocked(missionsApi.createDeclaredMission).mockRejectedValue(
      new ApiError('MISSION_NOT_FOUND', 404, 'Mission introuvable'),
    )
    const { wrapper, click } = await mountPage()

    await click(`Créer la mission : ${titleAt('Client libre')}`)
    await wrapper.get('#declared-mission-form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('#declared-mission-form').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(titleAt('Client libre'))
    expect(wrapper.find('.message--error').exists()).toBe(true)
  })
})
