import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Client } from '@/api/clients/clients.api'
import ClientAccount from './ClientAccount.vue'

const CLIENT: Client = {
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
  created_at: '2026-01-01T00:00:00Z',
  contacts: [],
}

describe('ClientAccount', () => {
  it('affiche le responsable, la raison sociale, le SIRET groupé, l’adresse sur trois lignes et le domaine', () => {
    const wrapper = mount(ClientAccount, { props: { client: CLIENT } })
    const rows = wrapper
      .findAll('dl > div')
      .map((row) => [row.get('dt').text(), row.get('dd').text()])
      .filter(([label]) => label !== 'Adresse')
    expect(rows).toEqual([
      ['Responsable d’affaires', 'Sophie Exemple'],
      ['Raison sociale', 'Banque Ouest'],
      ['SIRET', '123 456 789 00012'],
      ['Domaine e-mail', 'banque-ouest.example'],
      ['Présentation sur les CV', 'Nom citable'],
    ])
    expect(wrapper.findAll('.line').map((line) => line.text())).toEqual([
      '1 rue Exemple',
      '44000 Nantes',
      'France',
    ])
  })

  it('écrit « Non renseigné » pour ce qui manque, et saute les parties absentes de l’adresse', () => {
    const empty = mount(ClientAccount, {
      props: {
        client: {
          ...CLIENT,
          siret: null,
          address: null,
          postal_code: null,
          city: null,
          country: null,
          email_domain: null,
        },
      },
    })
    expect(empty.text().match(/Non renseigné/g)).toHaveLength(3)

    const partial = mount(ClientAccount, {
      props: { client: { ...CLIENT, address: null, postal_code: null } },
    })
    expect(partial.findAll('.line').map((line) => line.text())).toEqual(['Nantes', 'France'])
  })

  it('affiche le libellé d’un client anonymisé', () => {
    const wrapper = mount(ClientAccount, {
      props: {
        client: { ...CLIENT, citation_rule: 'anonymized', anonymized_label: 'Banque régionale' },
      },
    })
    expect(wrapper.text()).toContain('Anonymisé : Banque régionale')
  })
})
