import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { ClientContact } from '@/api/clients/clients.api'
import ContactForm from './ContactForm.vue'

const CONTACT: ClientContact = {
  id: 'p1',
  name: 'Alex Exemple',
  job_title: 'Responsable achats',
  email: 'alex@client.example',
  phone: '+33 1 23 45 67 89',
}

/** Mounts the form with the usual props. */
const mountForm = (props: Record<string, unknown> = {}) =>
  mount(ContactForm, {
    props: {
      title: 'Nouveau contact',
      submitLabel: 'Ajouter le contact',
      pending: false,
      ...props,
    },
  })

describe('ContactForm', () => {
  it('envoie le nom et met les champs vides à null', async () => {
    const wrapper = mountForm()
    await wrapper.get('#contact-name').setValue('  Alex   Exemple ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toEqual([
      [{ name: 'Alex   Exemple', job_title: null, email: null, phone: null }],
    ])
  })

  it('envoie tous les champs saisis', async () => {
    const wrapper = mountForm()
    await wrapper.get('#contact-name').setValue('Alex Exemple')
    await wrapper.get('#contact-job-title').setValue('Responsable achats')
    await wrapper.get('#contact-email').setValue('alex@client.example')
    await wrapper.get('#contact-phone').setValue('+33 1 23 45 67 89')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]).toEqual([
      {
        name: 'Alex Exemple',
        job_title: 'Responsable achats',
        email: 'alex@client.example',
        phone: '+33 1 23 45 67 89',
      },
    ])
  })

  it('préremplit le contact modifié et type les champs e-mail et téléphone', () => {
    const wrapper = mountForm({ contact: CONTACT })
    expect((wrapper.get('#contact-email').element as HTMLInputElement).value).toBe(
      'alex@client.example',
    )
    expect(wrapper.get('#contact-email').attributes('type')).toBe('email')
    expect(wrapper.get('#contact-phone').attributes('type')).toBe('tel')
    expect(wrapper.get('#contact-name').attributes('required')).toBeDefined()
  })

  it('annule sans rien envoyer', async () => {
    const wrapper = mountForm()
    await wrapper.get('button[type="button"]').trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})
