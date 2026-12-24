import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as clientsApi from '@/api/clients/clients.api'
import type { ClientSummary } from '@/api/clients/clients.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { ProjectSummary } from '@/api/projects/projects.api'
import { RouteName } from '@/router/route-name'
import ProjectsView from './ProjectsView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/projects/projects.api')

/** Fictitious row of the list. */
const row = (values: Partial<ProjectSummary> = {}): ProjectSummary => ({
  id: 'j1',
  name: 'Refonte du portail',
  client_id: 'c1',
  client_name: 'Banque Ouest',
  start_on: '2026-02-01',
  end_on: '2026-12-31',
  status: 'ongoing',
  consultant_count: 2,
  consultants: [],
  skills: ['Vue.js'],
  ...values,
})

/** Mounts the list at the given address. */
async function mountPage(path = '/projets') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projets', name: RouteName.Projects, component: ProjectsView },
      { path: '/clients/:id', name: RouteName.Client, component: { template: '<p>client</p>' } },
      { path: '/projets/:id', name: RouteName.Project, component: { template: '<p>fiche</p>' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(ProjectsView, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

describe('ProjectsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(projectsApi.listProjects).mockResolvedValue({ items: [row()], total: 1 })
    vi.mocked(projectsApi.listProjectSkills).mockResolvedValue([{ id: 's1', name: 'Vue.js' }])
    vi.mocked(clientsApi.listAllClients).mockResolvedValue([
      { id: 'c1', name: 'Banque Ouest' } as ClientSummary,
    ])
  })

  it('liste les projets avec leur client, leurs dates et leur état', async () => {
    const { wrapper } = await mountPage()
    const line = wrapper.get('tbody tr').text()
    expect(line).toContain('Banque Ouest')
    expect(line).toContain('01/02/2026 – 31/12/2026')
    expect(line).toContain('En cours')
    expect(wrapper.get('tbody a').attributes('href')).toBe('/projets/j1')
  })

  it('envoie les filtres posés', async () => {
    const { wrapper } = await mountPage()
    await wrapper.get('#project-q').setValue(' portail ')
    await wrapper.get('[aria-label="Client"]').setValue('c1')
    await wrapper.get('[aria-label="Technologie"]').setValue('s1')
    await wrapper.get('[aria-label="État"]').setValue('ended')
    await wrapper.get('input[type=checkbox]').setValue(true)
    await flushPromises()
    expect(projectsApi.listProjects).toHaveBeenLastCalledWith({
      q: 'portail',
      client_id: 'c1',
      skill_id: 's1',
      status: 'ended',
      mine: true,
    })
  })

  it('s’ouvre sur le client demandé par l’adresse', async () => {
    await mountPage('/projets?client=c1')
    expect(projectsApi.listProjects).toHaveBeenCalledWith({ client_id: 'c1' })
  })

  it('ignore la réponse d’une recherche dépassée', async () => {
    const { wrapper } = await mountPage()
    let answerSlow: (page: projectsApi.ProjectPage) => void = () => {}
    vi.mocked(projectsApi.listProjects)
      .mockReturnValueOnce(new Promise((resolve) => (answerSlow = resolve)))
      .mockResolvedValueOnce({ items: [row({ name: 'Récent' })], total: 1 })
    await wrapper.get('[aria-label="État"]').setValue('ended')
    await wrapper.get('[aria-label="État"]').setValue('upcoming')
    await flushPromises()
    answerSlow({ items: [row({ name: 'Dépassé' })], total: 9 })
    await flushPromises()
    expect(wrapper.get('tbody').text()).toContain('Récent')
    expect(wrapper.get('tbody').text()).not.toContain('Dépassé')
  })

  it('ajoute la page suivante et met le focus sur son premier projet', async () => {
    vi.mocked(projectsApi.listProjects)
      .mockResolvedValueOnce({ items: [row()], total: 2 })
      .mockResolvedValueOnce({ items: [row({ id: 'j2', name: 'Data' })], total: 2 })
    const { wrapper } = await mountPage()
    await wrapper.get('button.more').trigger('click')
    await flushPromises()
    expect(projectsApi.listProjects).toHaveBeenLastCalledWith({ offset: 1 })
    expect(wrapper.find('button.more').exists()).toBe(false)
    expect(document.activeElement?.textContent?.trim()).toBe('Data')
  })

  it('annonce une recherche sans résultat', async () => {
    vi.mocked(projectsApi.listProjects).mockResolvedValue({ items: [], total: 0 })
    const { wrapper } = await mountPage()
    expect(wrapper.text()).toContain('Aucun résultat. Élargissez la recherche.')
  })
})
