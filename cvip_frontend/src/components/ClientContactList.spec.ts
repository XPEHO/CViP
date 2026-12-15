import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { ClientContact } from '@/api/clients/clients.api'
import ClientContactList from './ClientContactList.vue'

const CONTACTS: ClientContact[] = [
  {
    id: 'p1',
    name: 'Alex Exemple',
    job_title: 'Responsable achats',
    email: 'alex@banque-ouest.example',
    phone: '+33 1 23 45 67 89',
  },
  { id: 'p2', name: 'Sam Fictif', job_title: null, email: null, phone: 'poste 12 34' },
]

describe('ClientContactList', () => {
  it('affiche la fonction, l’e-mail et le téléphone avec leurs liens', () => {
    const wrapper = mount(ClientContactList, { props: { contacts: CONTACTS, readonly: false } })
    const [first, second] = wrapper.findAll('li')
    expect(first!.text()).toContain('Responsable achats')
    expect(first!.find('a[href="mailto:alex@banque-ouest.example"]').exists()).toBe(true)
    expect(first!.get('a[href="tel:+33123456789"]').text()).toBe('+33 1 23 45 67 89')
    expect(second!.find('a[href^="mailto:"]').exists()).toBe(false)
    expect(second!.get('a[href^="tel:"]').attributes('href')).toBe('tel:1234')
  })

  it('émet la modification et la suppression du contact choisi', async () => {
    const wrapper = mount(ClientContactList, { props: { contacts: CONTACTS, readonly: false } })
    await wrapper.get('button[aria-label="Modifier Sam Fictif"]').trigger('click')
    await wrapper.get('button[aria-label="Supprimer Alex Exemple"]').trigger('click')
    expect(wrapper.emitted('edit')).toEqual([[CONTACTS[1]]])
    expect(wrapper.emitted('remove')).toEqual([[CONTACTS[0]]])
  })

  it('n’offre aucune action en lecture seule', () => {
    const wrapper = mount(ClientContactList, { props: { contacts: CONTACTS, readonly: true } })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.findAll('li')).toHaveLength(2)
  })
})
