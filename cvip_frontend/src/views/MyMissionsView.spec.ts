import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as missionsApi from '@/api/missions/missions.api'
import type { OwnMission } from '@/api/missions/missions.api'
import { RouteName } from '@/router/route-name'
import MyMissionsView from './MyMissionsView.vue'

vi.mock('@/api/missions/missions.api')

const MISSION = {
  id: 'm1',
  project_name: 'Refonte du portail',
  client_name: 'Banque Ouest',
  role: 'Tech lead',
  start_on: '2026-02-01',
  planned_end_on: '2026-06-30',
  actual_end_on: '2026-05-31',
  status: 'ended',
  described: false,
} as OwnMission

/** Mounts the page with these missions. */
async function mountPage(missions: OwnMission[]) {
  vi.mocked(missionsApi.listMyMissions).mockResolvedValue(missions)
  const stub = { template: '<p>mission</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: stub },
      { path: '/mes-missions/:id', name: RouteName.MyMission, component: stub },
    ],
  })
  const wrapper = mount(MyMissionsView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('MyMissionsView', () => {
  beforeEach(() => vi.resetAllMocks())

  it('liste les missions et compte celles à compléter', async () => {
    const wrapper = await mountPage([MISSION, { ...MISSION, id: 'm2', described: true }])
    expect(wrapper.text()).toContain('2 missions, dont 1 à compléter')
    const line = wrapper.get('tbody tr')
    expect(line.get('a').attributes('href')).toBe('/mes-missions/m1')
    expect(line.text()).toContain('Du 01/02/2026 au 31/05/2026')
    expect(line.text()).toContain('À compléter')
  })

  it('annonce l’absence de mission', async () => {
    const wrapper = await mountPage([])
    expect(wrapper.text()).toContain('Aucune mission pour le moment.')
  })
})
