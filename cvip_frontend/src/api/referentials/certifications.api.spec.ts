import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import { certificationsAdmin, suggestCertifications } from './certifications.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
}))

describe('certifications.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('demande les certifications du catalogue commun, texte encodé et nombre limité', async () => {
    await suggestCertifications('AWS & Azure')
    expect(request).toHaveBeenCalledWith('/certifications/suggest?q=AWS%20%26%20Azure&limit=8')
  })

  it('administre le catalogue, doublons fusionnés compris', async () => {
    await certificationsAdmin.list()
    expect(request).toHaveBeenCalledWith('/certifications?include_merged=true')
  })
})
