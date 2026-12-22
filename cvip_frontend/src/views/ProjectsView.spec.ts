import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as clientsApi from '@/api/clients/clients.api'
import type { ClientSummary } from '@/api/clients/clients.api'
import { ApiError } from '@/api/core/api-error'
import * as projectsApi from '@/api/projects/projects.api'
import type { Project, ProjectSummary } from '@/api/projects/projects.api'
import * as skillsApi from '@/api/referentials/skills.api'
import { RouteName } from '@/router/route-name'
import ProjectsView from './ProjectsView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/referentials/skills.api')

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
  skills: ['Vue.js'],
  ...values,
})

/** Mounts the list at the given address. */
async function mountPage(path = '/projets') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projets', name: RouteName.Projects, component: ProjectsView },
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
    vi.mocked(skillsApi.suggestSkillNames).mockResolvedValue([])
    vi.mocked(projectsApi.listProjects).mockResolvedValue({ items: [row()], total: 1 })
    vi.mocked(projectsApi.listProjectSkills).mockResolvedValue([{ id: 's1', name: 'Vue.js' }])
    vi.mocked(clientsApi.listAllClients).mockResolvedValue([
      { id: 'c1', name: 'Banque Ouest' } as ClientSummary,
    ])
  })

  it('liste les projets avec leur client, leur période et leur statut', async () => {
    const { wrapper } = await mountPage()
    expect(wrapper.text()).toContain('1 projet')
    const line = wrapper.get('tbody tr').text()
    expect(line).toContain('Banque Ouest')
    expect(line).toContain('Du 01/02/2026 au 31/12/2026')
    expect(line).toContain('En cours')
    expect(wrapper.get('tbody a').attributes('href')).toBe('/projets/j1')
  })

  it('envoie les filtres posés', async () => {
    const { wrapper } = await mountPage()
    await wrapper.get('#project-q').setValue(' portail ')
    await wrapper.get('#project-client-filter').setValue('c1')
    await wrapper.get('#project-skill-filter').setValue('s1')
    await wrapper.get('#project-status-filter').setValue('ended')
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

  it('ignore la réponse d’une recherche dépassée', async () => {
    const { wrapper } = await mountPage()
    let answerSlow: (page: projectsApi.ProjectPage) => void = () => {}
    vi.mocked(projectsApi.listProjects)
      .mockReturnValueOnce(new Promise((resolve) => (answerSlow = resolve)))
      .mockResolvedValueOnce({ items: [row({ name: 'Récent' })], total: 1 })
    await wrapper.get('#project-status-filter').setValue('ended')
    await wrapper.get('#project-status-filter').setValue('upcoming')
    await flushPromises()
    answerSlow({ items: [row({ name: 'Dépassé' })], total: 9 })
    await flushPromises()
    expect(wrapper.get('tbody').text()).toContain('Récent')
    expect(wrapper.text()).toContain('1 projet')
  })

  it('ajoute la page suivante et met le focus sur son premier projet', async () => {
    vi.mocked(projectsApi.listProjects)
      .mockResolvedValueOnce({ items: [row()], total: 2 })
      .mockResolvedValueOnce({ items: [row({ id: 'j2', name: 'Data' })], total: 2 })
    const { wrapper } = await mountPage()
    await wrapper.get('button.more').trigger('click')
    await flushPromises()
    expect(projectsApi.listProjects).toHaveBeenLastCalledWith({ offset: 1 })
    expect(document.activeElement?.textContent?.trim()).toBe('Data')
    expect(wrapper.find('button.more').exists()).toBe(false)
  })

  it('ouvre depuis une fiche client le formulaire, avec ce client, puis crée le projet', async () => {
    vi.mocked(projectsApi.createProject).mockResolvedValue({ id: 'j9' } as Project)
    const { wrapper, router } = await mountPage('/projets?client=c1&nouveau=1')
    expect(projectsApi.listProjects).toHaveBeenCalledWith({ client_id: 'c1' })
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

  it('garde le formulaire quand le serveur refuse le projet', async () => {
    vi.mocked(projectsApi.createProject).mockRejectedValue(
      new ApiError('PROJECT_DUPLICATE', 409, 'Ce client a déjà un projet de ce nom.'),
    )
    const { wrapper } = await mountPage()
    await wrapper.get('.page-header button').trigger('click')
    await wrapper.get('form.project-form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('output').text()).toContain('déjà un projet')
    expect(wrapper.find('form.project-form').exists()).toBe(true)
  })
})
