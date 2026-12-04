import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Share } from '@/api/cv/cv.api'
import ShareRecipientsTable from './ShareRecipientsTable.vue'

const SHARE: Share = {
  id: 's1',
  expires_at: '2027-02-01T00:00:00Z',
  allow_download: true,
  revoked_at: null,
  created_at: '2027-01-01T00:00:00Z',
  recipients: [
    {
      id: 'r1',
      name: 'Alex Exemple',
      email: 'alex@example.org',
      revoked_at: null,
      views: 3,
      downloads: 1,
      last_viewed_at: '2027-01-05T10:00:00Z',
    },
    {
      id: 'r2',
      name: 'Sam Exemple',
      email: 'sam@example.org',
      revoked_at: '2027-01-06T10:00:00Z',
      views: 0,
      downloads: 0,
      last_viewed_at: null,
    },
  ],
}

describe('ShareRecipientsTable', () => {
  it('liste les destinataires avec leurs consultations, et un tiret sans consultation', () => {
    const wrapper = mount(ShareRecipientsTable, { props: { share: SHARE, canEdit: true } })

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Alex Exemple')
    expect(rows[0]!.text()).toContain('alex@example.org')
    expect(rows[1]!.text()).toContain('—')
  })

  it('propose de révoquer un lien actif et marque un lien déjà révoqué', async () => {
    const wrapper = mount(ShareRecipientsTable, { props: { share: SHARE, canEdit: true } })

    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]!.attributes('aria-label')).toBe('Révoquer le lien de Alex Exemple')
    expect(wrapper.text()).toContain('Révoqué')

    await buttons[0]!.trigger('click')

    expect(wrapper.emitted('revoke')).toEqual([['r1']])
  })

  it('ne propose pas de révoquer sans droit d’écriture ni sur un partage révoqué', () => {
    const readOnly = mount(ShareRecipientsTable, { props: { share: SHARE, canEdit: false } })
    const revoked = mount(ShareRecipientsTable, {
      props: { share: { ...SHARE, revoked_at: '2027-01-07T00:00:00Z' }, canEdit: true },
    })

    expect(readOnly.find('button').exists()).toBe(false)
    expect(revoked.find('button').exists()).toBe(false)
  })
})
