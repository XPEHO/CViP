import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import { suggestSkills } from './skills.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
}))

describe('skills.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('demande les suggestions du référentiel, texte encodé et nombre limité', async () => {
    await suggestSkills('C# .NET')
    expect(request).toHaveBeenCalledWith('/skills/suggest?q=C%23%20.NET&limit=8')
  })

  it('accepte une autre limite', async () => {
    await suggestSkills('vue', 3)
    expect(request).toHaveBeenCalledWith('/skills/suggest?q=vue&limit=3')
  })
})
