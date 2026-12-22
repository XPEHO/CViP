import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/core/api-error'
import * as cvApi from '@/api/cv/cv.api'
import type { ConsultantSummary } from '@/api/cv/cv.api'
import * as missionsApi from '@/api/missions/missions.api'
import type { Mission } from '@/api/missions/missions.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { Project } from '@/api/projects/projects.api'
import { RouteName } from '@/router/route-name'
import ProjectView from './ProjectView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/missions/missions.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/referentials/skills.api')

const MISSION: Mission = {
  id: 'm1',
  project_id: 'j1',
  consultant_id: 'k1',
  consultant_name: 'Camille Exemple',
  role: 'Tech lead',
  occupancy: 80,
  start_on: '2026-02-01',
  planned_end_on: '2026-06-30',
  actual_end_on: null,
  status: 'ongoing',
  team_context: null,
  achievements: '',
  skills: [],
  described: false,
}

/** Fictitious project sheet with one mission. */
const project = (values: Partial<Project> = {}): Project => ({
  id: 'j1',
  name: 'Refonte du portail',
  client_id: 'c1',
  client_name: 'Banque Ouest',
  start_on: '2026-02-01',
  end_on: null,
  status: 'ongoing',
  consultant_count: 1,
  skills: ['Vue.js'],
  description: 'Portail des clients.',
  cv_label: 'Banque régionale — Refonte du portail',
  sector_name: 'Banque',
  owner_name: 'Sophie Exemple',
  created_at: '2026-01-01T00:00:00Z',
  missions: [MISSION],
  ...values,
})

/** Mounts the sheet of the project `j1`. */
async function mountPage(sheet: Project = project()) {
  vi.mocked(projectsApi.getProject).mockResolvedValue(sheet)
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projets', name: RouteName.Projects, component: stub },
      { path: '/projets/:id', name: RouteName.Project, component: stub },
      { path: '/clients/:id', name: RouteName.Client, component: stub },
    ],
  })
  await router.push('/projets/j1')
  const wrapper = mount(ProjectView, {
    props: { id: 'j1' },
    global: { plugins: [router] },
    attachTo: document.body,
  })
  await flushPromises()
  /** Clicks the button with this visible or accessible name. */
  const click = async (name: string) => {
    const button = wrapper
      .findAll('button')
      .find((b) => b.attributes('aria-label') === name || b.text() === name)
    await button!.trigger('click')
    await flushPromises()
  }
  return { wrapper, router, click }
}

describe('ProjectView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.listConsultants).mockResolvedValue([
      { id: 'k2', first_name: 'Alex', last_name: 'Fictif' } as ConsultantSummary,
    ])
  })

  it('affiche la description, le libellé sur les CV et les missions', async () => {
    const { wrapper } = await mountPage()
    const text = wrapper.text()
    expect(text).toContain('Portail des clients.')
    expect(text).toContain('Banque régionale — Refonte du portail')
    const mission = wrapper.get('tbody tr').text()
    expect(mission).toContain('Camille Exemple')
    expect(mission).toContain('80 %')
    expect(mission).toContain('Du 01/02/2026 au 30/06/2026')
    expect(mission).toContain('À compléter')
  })

  it('modifie le projet sans envoyer son client', async () => {
    vi.mocked(projectsApi.updateProject).mockResolvedValue(project({ name: 'Portail 2' }))
    const { wrapper, click } = await mountPage()
    await click('Modifier')
    await wrapper.get('#project-name').setValue('Portail 2')
    await wrapper.get('form.project-form').trigger('submit')
    await flushPromises()
    expect(projectsApi.updateProject).toHaveBeenCalledWith('j1', {
      name: 'Portail 2',
      description: 'Portail des clients.',
      start_on: '2026-02-01',
      end_on: null,
      skills: ['Vue.js'],
    })
    expect(wrapper.get('h1').text()).toBe('Portail 2')
    expect(document.activeElement?.textContent).toBe('Description commune')
  })

  it('affecte un consultant', async () => {
    vi.mocked(missionsApi.createMission).mockResolvedValue(project())
    const { wrapper, click } = await mountPage(project({ missions: [] }))
    await click('Affecter un consultant')
    await wrapper.get('#mission-consultant').setValue('k2')
    await wrapper.get('#mission-role').setValue(' Développeur ')
    await wrapper.get('#mission-occupancy').setValue('50')
    await wrapper.get('form.mission-form').trigger('submit')
    await flushPromises()
    expect(missionsApi.createMission).toHaveBeenCalledWith('j1', {
      consultant_id: 'k2',
      role: 'Développeur',
      occupancy: 50,
      start_on: '2026-02-01',
      planned_end_on: null,
      actual_end_on: null,
    })
    expect(wrapper.find('form.mission-form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Camille Exemple')
  })

  it('termine une mission par sa fin réelle', async () => {
    vi.mocked(missionsApi.updateMission).mockResolvedValue(project())
    const { wrapper, click } = await mountPage()
    await click('Modifier la mission de Camille Exemple')
    expect(wrapper.find('#mission-consultant').exists()).toBe(false)
    await wrapper.get('#mission-actual-end').setValue('2026-05-31')
    await wrapper.get('form.mission-form').trigger('submit')
    await flushPromises()
    expect(missionsApi.updateMission).toHaveBeenCalledWith('m1', {
      role: 'Tech lead',
      occupancy: 80,
      start_on: '2026-02-01',
      planned_end_on: '2026-06-30',
      actual_end_on: '2026-05-31',
    })
  })

  it('supprime une mission après confirmation', async () => {
    vi.mocked(missionsApi.deleteMission).mockResolvedValue(project({ missions: [] }))
    const { wrapper, click } = await mountPage()
    await click('Supprimer la mission de Camille Exemple')
    expect(missionsApi.deleteMission).not.toHaveBeenCalled()
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()
    expect(missionsApi.deleteMission).toHaveBeenCalledWith('m1')
    expect(wrapper.text()).toContain('Aucun consultant sur ce projet.')
  })

  it('ne supprime qu’un projet sans mission, puis revient à la liste', async () => {
    const withMission = await mountPage()
    expect(withMission.wrapper.find('.page-header .btn--danger').exists()).toBe(false)
    withMission.wrapper.unmount()

    vi.mocked(projectsApi.deleteProject).mockResolvedValue()
    const { wrapper, router } = await mountPage(project({ missions: [] }))
    await wrapper.get('.page-header .btn--danger').trigger('click')
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()
    expect(projectsApi.deleteProject).toHaveBeenCalledWith('j1')
    expect(router.currentRoute.value.path).toBe('/projets')
  })

  it('relit la fiche quand la mission a disparu entre-temps', async () => {
    vi.mocked(missionsApi.updateMission).mockRejectedValue(
      new ApiError('MISSION_NOT_FOUND', 404, 'Mission introuvable.'),
    )
    const { wrapper, click } = await mountPage()
    await click('Modifier la mission de Camille Exemple')
    vi.mocked(projectsApi.getProject).mockResolvedValue(project({ missions: [] }))
    await wrapper.get('form.mission-form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('output').text()).toBe('Mission introuvable.')
    expect(wrapper.find('form.mission-form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Aucun consultant sur ce projet.')
  })
})
