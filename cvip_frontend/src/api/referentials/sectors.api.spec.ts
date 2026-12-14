import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import { sectorsAdmin } from './sectors.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
}))

describe('sectors.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('administre les secteurs, doublons fusionnés compris', async () => {
    await sectorsAdmin.list()
    expect(request).toHaveBeenCalledWith('/sectors?include_merged=true')
    expect(sectorsAdmin.merge).toBeDefined()
  })
})
