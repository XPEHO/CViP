import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Client } from '@/api/clients/clients.api'
import type { Sector } from '@/api/referentials/sectors.api'
import ClientForm from './ClientForm.vue'

const SECTORS: Sector[] = [
  { id: 's1', name_fr: 'Banque et assurance', name_en: null, active: true, merged_into_id: null },
  { id: 's2', name_fr: 'Énergie', name_en: null, active: true, merged_into_id: null },
]
const OWNERS = [
  { id: 'u1', name: 'Sophie Exemple' },
  { id: 'u2', name: 'Alex Fictif' },
]
const CLIENT: Client = {
  id: 'c1',
  name: 'Client Exemple SA',
  siret: '12345678900012',
  sector_id: 's1',
  sector_name: 'Banque et assurance',
  address: '1 rue Exemple',
  postal_code: '44000',
  city: 'Nantes',
  country: 'France',
  email_domain: 'client.example',
  citation_rule: 'citable',
  anonymized_label: null,
  owner_id: 'u2',
  owner_name: 'Alex Fictif',
  archived_at: null,
  created_at: '2026-01-01T00:00:00Z',
  contacts: [],
}

/** Mounts the form with the usual props. */
const mountForm = (props: Record<string, unknown> = {}) =>
  mount(ClientForm, {
    props: {
      title: 'Nouveau client',
      submitLabel: 'Créer le client',
      sectors: SECTORS,
      owners: OWNERS,
      defaultOwnerId: 'u1',
      pending: false,
      ...props,
    },
  })

describe('ClientForm', () => {
  it('propose le responsable par défaut et envoie les champs vides à null', async () => {
    const wrapper = mountForm()
    expect((wrapper.get('#client-owner').element as HTMLSelectElement).value).toBe('u1')

    await wrapper.get('#client-name').setValue('  Banque Ouest  ')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([
      [
        {
          name: 'Banque Ouest',
          siret: null,
          sector_id: null,
          address: null,
          postal_code: null,
          city: null,
          country: null,
          email_domain: null,
          citation_rule: 'citable',
          anonymized_label: null,
          owner_id: 'u1',
        },
      ],
    ])
  })

  it('envoie tous les champs saisis', async () => {
    const wrapper = mountForm()
    await wrapper.get('#client-name').setValue('Banque Ouest')
    await wrapper.get('#client-siret').setValue('123 456 789 00012')
    await wrapper.get('#client-sector').setValue('s2')
    await wrapper.get('#client-owner').setValue('u2')
    await wrapper.get('#client-address').setValue('1 rue Exemple')
    await wrapper.get('#client-postal-code').setValue('44000')
    await wrapper.get('#client-city').setValue('Nantes')
    await wrapper.get('#client-country').setValue('France')
    await wrapper.get('#client-email-domain').setValue('banque-ouest.example')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]).toEqual([
      {
        name: 'Banque Ouest',
        siret: '123 456 789 00012',
        sector_id: 's2',
        address: '1 rue Exemple',
        postal_code: '44000',
        city: 'Nantes',
        country: 'France',
        email_domain: 'banque-ouest.example',
        citation_rule: 'citable',
        anonymized_label: null,
        owner_id: 'u2',
      },
    ])
  })

  it('préremplit la fiche modifiée', () => {
    const wrapper = mountForm({ client: CLIENT, title: 'Modifier le client' })
    expect((wrapper.get('#client-name').element as HTMLInputElement).value).toBe(
      'Client Exemple SA',
    )
    expect((wrapper.get('#client-sector').element as HTMLSelectElement).value).toBe('s1')
    expect((wrapper.get('#client-owner').element as HTMLSelectElement).value).toBe('u2')
    expect((wrapper.get('#client-city').element as HTMLInputElement).value).toBe('Nantes')
  })

  it('garde le responsable et le secteur actuels même s’ils ne sont plus proposés', () => {
    const wrapper = mountForm({
      client: {
        ...CLIENT,
        sector_id: 's9',
        sector_name: 'Ancien secteur',
        owner_id: 'u9',
        owner_name: 'Ancien Compte',
      },
    })
    const options = (id: string) => wrapper.findAll(`#${id} option`).map((option) => option.text())
    expect(options('client-sector')).toContain('Ancien secteur')
    expect(options('client-owner')).toContain('Ancien Compte')
    expect((wrapper.get('#client-owner').element as HTMLSelectElement).value).toBe('u9')
  })

  it('exige une raison sociale et un responsable, et limite les longueurs', () => {
    const wrapper = mountForm()
    expect(wrapper.get('#client-name').attributes('required')).toBeDefined()
    expect(wrapper.get('#client-name').attributes('maxlength')).toBe('200')
    expect(wrapper.get('#client-owner').attributes('required')).toBeDefined()
    expect(wrapper.get('#client-address').attributes('maxlength')).toBe('300')
  })

  it('annule sans rien envoyer et désactive l’envoi pendant l’appel', async () => {
    const wrapper = mountForm({ pending: true })
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('button[type="button"]').trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('submit')).toBeUndefined()
  })

  it('demande un libellé pour un client anonymisé, et l’oublie sinon', async () => {
    const wrapper = mountForm({ client: CLIENT })
    expect(wrapper.find('#client-anonymized-label').exists()).toBe(false)
    await wrapper.get('#client-citation-rule').setValue('anonymized')
    const label = wrapper.get('#client-anonymized-label')
    expect(label.attributes('required')).toBeDefined()
    await label.setValue(' Banque régionale ')
    await wrapper.get('form').trigger('submit')
    await wrapper.get('#client-citation-rule').setValue('not_citable')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toMatchObject([
      [{ citation_rule: 'anonymized', anonymized_label: 'Banque régionale' }],
      [{ citation_rule: 'not_citable', anonymized_label: null }],
    ])
  })
})
