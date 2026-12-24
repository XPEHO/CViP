import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/api/core/api-error'
import * as missionsApi from '@/api/missions/missions.api'
import type { OwnMission } from '@/api/missions/missions.api'
import * as skillsApi from '@/api/referentials/skills.api'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import MyMissionView from './MyMissionView.vue'

vi.mock('@/api/missions/missions.api')
vi.mock('@/api/referentials/skills.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const MISSION: OwnMission = {
  id: 'm1',
  project_id: 'j1',
  consultant_id: 'k1',
  consultant_job_title: null,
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
  project_name: 'Refonte du portail',
  project_description: 'Portail des clients.',
  project_skills: ['Vue.js'],
  client_name: 'Banque Ouest',
  sector_name: null,
  owner_name: 'Sophie Exemple',
  created_by_name: 'Alex Fictif',
  created_at: '2026-01-15T10:00:00Z',
}

/** Opens the page of the mission `m1`. */
async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'camille@example.org',
    name: null,
    roles: ['consultant'],
    consultant_id: 'k1',
    must_change_password: false,
    capabilities: [],
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/mes-missions',
        name: RouteName.MyMissions,
        component: { template: '<p>liste</p>' },
      },
      {
        path: '/mes-missions/:id',
        name: RouteName.MyMission,
        component: MyMissionView,
        props: true,
      },
    ],
  })
  await router.push('/mes-missions/m1')
  const wrapper = mount(RouterView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('MyMissionView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(skillsApi.suggestSkillNames).mockResolvedValue([])
    vi.mocked(missionsApi.getMyMission).mockResolvedValue(MISSION)
  })

  it('affiche ce que le commercial a renseigné, sans champ pour le modifier', async () => {
    const { wrapper } = await mountPage()
    const card = wrapper.get('section.card')
    for (const text of ['Banque Ouest', 'Tech lead', '80 %', 'Portail des clients.', 'Vue.js']) {
      expect(card.text()).toContain(text)
    }
    expect(card.text()).toContain('Renseigné par Alex Fictif le 15/01/2026')
    expect(card.find('input, textarea, select').exists()).toBe(false)
  })

  it('enregistre la contribution, compétence encore dans le champ comprise', async () => {
    vi.mocked(missionsApi.saveContribution).mockResolvedValue({
      ...MISSION,
      achievements: 'API de paiement',
      skills: ['Node.js'],
      described: true,
    })
    const { wrapper, router } = await mountPage()
    await wrapper.get('#achievements').setValue(' API de paiement ')
    await wrapper.get('#mission-skill').setValue('Node.js')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(missionsApi.saveContribution).toHaveBeenCalledWith('m1', {
      team_context: null,
      achievements: 'API de paiement',
      skills: ['Node.js'],
    })
    expect(wrapper.text()).toContain('Mission enregistrée.')
    expect(wrapper.text()).toContain('Complète')

    // Saved: leaving asks nothing.
    await router.push('/mes-missions')
    expect(router.currentRoute.value.path).toBe('/mes-missions')
  })

  it('demande confirmation avant de quitter une saisie non enregistrée', async () => {
    const { wrapper, router } = await mountPage()
    await wrapper.get('#team-context').setValue('Équipe de 8 personnes')
    const leaving = router.push('/mes-missions')
    await flushPromises()
    expect(wrapper.find('dialog[open]').exists()).toBe(true)
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await leaving
    expect(router.currentRoute.value.path).toBe('/mes-missions')
  })

  it('affiche l’erreur d’une mission introuvable', async () => {
    vi.mocked(missionsApi.getMyMission).mockRejectedValue(
      new ApiError('MISSION_NOT_FOUND', 404, 'Mission introuvable.'),
    )
    const { wrapper } = await mountPage()
    expect(wrapper.get('output').text()).toBe('Mission introuvable.')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
