import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as clientsApi from '@/api/clients/clients.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import { useClientOptions } from './useClientOptions'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/referentials/sectors.api')

describe('useClientOptions', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(clientsApi.listClientOwners).mockResolvedValue([{ id: 'u1', name: 'Sophie Exemple' }])
    vi.mocked(sectorsApi.listActiveSectors).mockResolvedValue([])
  })

  it('ne charge rien tant qu’on ne le demande pas, puis une seule fois', async () => {
    const options = useClientOptions()
    expect(clientsApi.listClientOwners).not.toHaveBeenCalled()
    expect(sectorsApi.listActiveSectors).not.toHaveBeenCalled()

    await options.loadOwners()
    await options.loadOwners()
    await options.loadSectors()
    await options.loadSectors()

    expect(clientsApi.listClientOwners).toHaveBeenCalledTimes(1)
    expect(sectorsApi.listActiveSectors).toHaveBeenCalledTimes(1)
    expect(options.owners.value).toEqual([{ id: 'u1', name: 'Sophie Exemple' }])
  })

  it('réessaie au prochain appel quand un chargement a échoué', async () => {
    vi.mocked(clientsApi.listClientOwners).mockRejectedValueOnce(new Error('réseau'))
    const options = useClientOptions()

    await expect(options.loadOwners()).rejects.toThrow('réseau')
    await options.loadOwners()

    expect(clientsApi.listClientOwners).toHaveBeenCalledTimes(2)
    expect(options.owners.value).toHaveLength(1)
  })
})
