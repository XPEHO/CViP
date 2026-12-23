import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Share, VersionSummary } from '@/api/cv/cv.api'
import ConsultantShares from './ConsultantShares.vue'

const VERSION: VersionSummary = {
  id: 'v1',
  consultant_id: 'c1',
  client: null,
  name: 'AO Banque',
  status: 'sent',
  updated_at: '2027-01-01T00:00:00Z',
}

const SHARE: Share = {
  id: 's1',
  expires_at: '2999-02-01T00:00:00Z',
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-01T00:00:00Z',
  recipients: [
    {
      id: 'r1',
      name: 'Alex Exemple',
      email: 'alex@example.org',
      revoked_at: null,
      views: 2,
      downloads: 0,
      last_viewed_at: '2027-01-05T10:00:00Z',
    },
  ],
}

describe('ConsultantShares', () => {
  it('liste chaque version partagée, ses destinataires et leurs consultations', () => {
    const wrapper = mount(ConsultantShares, {
      props: { versions: [{ version: VERSION, shares: [SHARE] }] },
    })

    expect(wrapper.get('h3').text()).toBe('AO Banque')
    expect(wrapper.text()).toContain('Actif')
    expect(wrapper.text()).toContain('Alex Exemple')
    expect(wrapper.get('tbody tr').text()).toContain('2')
  })

  it('ne propose aucune révocation au consultant', () => {
    const wrapper = mount(ConsultantShares, {
      props: { versions: [{ version: VERSION, shares: [SHARE] }] },
    })

    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('indique quand le CV n’a jamais été partagé', () => {
    const wrapper = mount(ConsultantShares, { props: { versions: [] } })

    expect(wrapper.text()).toContain("Votre CV n'a encore été partagé avec personne.")
  })
})
