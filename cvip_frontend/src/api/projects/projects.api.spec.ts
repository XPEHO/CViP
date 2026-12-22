import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  listProjectSkills,
  updateProject,
} from './projects.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
}))

describe('projects.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('liste les projets sans filtre, ou avec les filtres posés', async () => {
    await listProjects()
    expect(request).toHaveBeenLastCalledWith('/projects')
    await listProjects({ q: 'a & b', client_id: 'c1', status: 'ongoing', mine: true, offset: 50 })
    expect(request).toHaveBeenLastCalledWith(
      '/projects?q=a+%26+b&client_id=c1&status=ongoing&mine=true&offset=50',
    )
    await listProjectSkills()
    expect(request).toHaveBeenLastCalledWith('/projects/skills')
  })

  it('lit, crée, modifie et supprime un projet', async () => {
    await getProject('j1')
    expect(request).toHaveBeenLastCalledWith('/projects/j1')
    const values = {
      client_id: 'c1',
      name: 'Refonte',
      description: '',
      start_on: '2026-02-01',
      end_on: null,
      skills: ['Vue.js'],
    }
    await createProject(values)
    expect(request).toHaveBeenLastCalledWith('/projects', {
      method: 'POST',
      body: JSON.stringify(values),
    })
    await updateProject('j1', { end_on: '2026-06-30' })
    expect(request).toHaveBeenLastCalledWith('/projects/j1', {
      method: 'PATCH',
      body: JSON.stringify({ end_on: '2026-06-30' }),
    })
    await deleteProject('j1')
    expect(request).toHaveBeenLastCalledWith('/projects/j1', { method: 'DELETE' })
  })
})
