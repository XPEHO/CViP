import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import {
  createDeclaredMission,
  createMission,
  deleteMission,
  dismissDeclaredMission,
  getMissionOverview,
  listDeclaredMissions,
  updateMission,
} from './missions.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
}))

describe('missions.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('affecte un consultant, modifie et supprime sa mission', async () => {
    const values = {
      consultant_id: 'k1',
      role: 'Tech lead',
      occupancy: 80,
      start_on: '2026-02-01',
      planned_end_on: null,
      actual_end_on: null,
    }
    await createMission('j1', values)
    expect(request).toHaveBeenLastCalledWith('/projects/j1/missions', {
      method: 'POST',
      body: JSON.stringify(values),
    })
    await updateMission('m1', { occupancy: 50 })
    expect(request).toHaveBeenLastCalledWith('/missions/m1', {
      method: 'PATCH',
      body: JSON.stringify({ occupancy: 50 }),
    })
    await deleteMission('m1')
    expect(request).toHaveBeenLastCalledWith('/missions/m1', { method: 'DELETE' })
  })

  it('lit les missions, et traite celles que les consultants ont ajoutées', async () => {
    await getMissionOverview()
    expect(request).toHaveBeenLastCalledWith('/missions')
    await listDeclaredMissions()
    expect(request).toHaveBeenLastCalledWith('/missions/declared')
    await dismissDeclaredMission('e1', true)
    expect(request).toHaveBeenLastCalledWith('/missions/declared/e1', {
      method: 'PATCH',
      body: JSON.stringify({ dismissed: true }),
    })
    const values = {
      client_id: null,
      project_id: null,
      project_name: 'Portail',
      role: 'Dev',
      occupancy: 100,
      start_on: '2026-02-01',
      planned_end_on: null,
    }
    await createDeclaredMission('e1', values)
    expect(request).toHaveBeenLastCalledWith('/missions/declared/e1/mission', {
      method: 'POST',
      body: JSON.stringify(values),
    })
  })
})
