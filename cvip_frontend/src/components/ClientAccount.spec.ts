import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Client } from '@/api/clients/clients.api'
import ClientAccount from './ClientAccount.vue'

/** Fictitious client sheet. */
const client = (values: Partial<Client> = {}): Client => ({
  id: 'c1',
  name: 'Banque Ouest',
  siret: '12345678900012',
  sector_id: null,
  sector_name: null,
  address: '1 rue Exemple',
  postal_code: '44000',
  city: 'Nantes',
  country: 'France',
  email_domain: 'banque-ouest.example',
  citation_rule: 'citable',
  anonymized_label: null,
  owner_id: 'u1',
  owner_name: 'Sophie Exemple',
  archived_at: null,
  created_at: '2024-03-01T00:00:00Z',
  contacts: [],
  ...values,
})

describe('ClientAccount', () => {
  it('affiche le SIRET groupé, l’adresse sur une ligne et l’année d’arrivée', () => {
    const text = mount(ClientAccount, { props: { client: client() } }).text()
    expect(text).toContain('123 456 789 00012')
    expect(text).toContain('1 rue Exemple, 44000 Nantes, France')
    expect(text).toContain('Sophie Exemple')
    expect(text).toContain('2024')
  })

  it('écrit « Non renseigné » pour ce qui manque, et saute les parties absentes de l’adresse', () => {
    const wrapper = mount(ClientAccount, {
      props: {
        client: client({ siret: null, email_domain: null, postal_code: null, country: null }),
      },
    })
    expect(wrapper.text().match(/Non renseigné/g)).toHaveLength(2)
    expect(wrapper.text()).toContain('1 rue Exemple, Nantes')
  })
})
