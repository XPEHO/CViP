import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import { listSkillLevels, skillLevelsAdmin } from './skill-levels.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
}))

describe('skill-levels.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('lit les niveaux actifs de l’échelle', async () => {
    await listSkillLevels()
    expect(request).toHaveBeenCalledWith('/skill-levels?active=true')
  })

  it('administre toute l’échelle, sans fusion', async () => {
    await skillLevelsAdmin.list()
    expect(request).toHaveBeenCalledWith('/skill-levels')
    expect(skillLevelsAdmin.merge).toBeUndefined()
  })
})
