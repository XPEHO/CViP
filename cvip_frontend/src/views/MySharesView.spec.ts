import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import * as sharesApi from '@/api/shares/shares.api'
import type { SessionUser } from '@/api/auth/auth.api'
import type { ListedShare } from '@/api/shares/shares.api'
import { useSessionStore } from '@/stores/session'
import MySharesView from './MySharesView.vue'

vi.mock('@/api/shares/shares.api')

const SHARE: ListedShare = {
  id: 's1',
  expires_at: '2099-01-01T10:00:00Z',
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-05T10:00:00Z',
  recipients: [
    {
      id: 'r1',
      name: 'Alice Client',
      email: 'alice@example.org',
      revoked_at: null,
      views: 0,
      downloads: 0,
      last_viewed_at: null,
    },
  ],
  version: { id: 'v1', name: 'AO fictif', status: 'sent' },
  client: { id: 'k1', name: 'Banque fictive' },
  consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
}

describe('MySharesView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    useSessionStore().user = { consultant_id: 'c1' } as SessionUser
  })

  it('montre qui a reçu le CV, partages terminés compris, sans rien pouvoir changer', async () => {
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([SHARE])

    const wrapper = mount(MySharesView)
    await flushPromises()

    expect(sharesApi.listAllShares).toHaveBeenCalledWith({
      consultant_id: 'c1',
      include_ended: true,
    })
    expect(wrapper.get('h2').text()).toBe('AO fictif')
    expect(wrapper.text()).toContain('Alice Client')
    expect(wrapper.text()).toContain('Jamais ouvert')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('dit quand le CV n’a été partagé avec personne', async () => {
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([])

    const wrapper = mount(MySharesView)
    await flushPromises()

    expect(wrapper.text()).toContain('Votre CV n’a encore été partagé avec personne.')
  })
})
