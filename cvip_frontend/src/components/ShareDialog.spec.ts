import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import ShareDialog from './ShareDialog.vue'

enableAutoUnmount(afterEach)

/** Window open on a version without client. */
async function mountDialog(props: Partial<InstanceType<typeof ShareDialog>['$props']> = {}) {
  const wrapper = mount(ShareDialog, {
    attachTo: document.body,
    props: {
      open: false,
      client: null,
      person: null,
      sections: ['skills', 'aiExpertise'],
      ...props,
    },
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

/** Button with this text or accessible name. */
const button = (wrapper: Awaited<ReturnType<typeof mountDialog>>, name: string) =>
  wrapper.findAll('button').find((b) => b.text() === name || b.attributes('aria-label') === name)!

describe('ShareDialog', () => {
  it('dit ce que lira le client d’un CV anonymisé', async () => {
    const wrapper = await mountDialog()
    expect(wrapper.text()).toContain('Le client verra un CV anonymisé : compétences, expertise IA.')
  })

  it('ajoute et retire des destinataires, le focus sur le bon champ', async () => {
    const wrapper = await mountDialog()
    expect(wrapper.find('[aria-label^="Retirer le destinataire"]').exists()).toBe(false)
    await wrapper.get('input[type=text]').setValue('Alex')

    await button(wrapper, 'Ajouter un destinataire').trigger('click')
    await flushPromises()
    const names = wrapper.findAll<HTMLInputElement>('input[type=text]')
    expect(names).toHaveLength(2)
    expect(document.activeElement).toBe(names[1]!.element)

    await names[1]!.setValue('Sam')
    await button(wrapper, 'Retirer le destinataire 1').trigger('click')
    await flushPromises()
    const left = wrapper.findAll<HTMLInputElement>('input[type=text]')
    expect(left.map(({ element }) => element.value)).toEqual(['Sam'])
    expect(document.activeElement).toBe(left[0]!.element)
  })

  it('accepte une autre durée et annonce le filigrane du PDF', async () => {
    const wrapper = await mountDialog()
    await wrapper.get('input[type=text]').setValue('Alex')
    await wrapper.get('input[type=email]').setValue('alex@example.org')
    expect(wrapper.text()).not.toContain('filigrane')
    await wrapper.get('input[type=checkbox]').setValue(true)
    expect(wrapper.text()).toContain('filigrane')

    await wrapper
      .findAll('option')
      .find((option) => option.text() === 'Autre durée')!
      .setValue()
    const days = wrapper.get('input[type=number]')
    expect(days.attributes('max')).toBe('90')
    await days.setValue(45)
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')![0]).toMatchObject([{ expires_in_days: 45 }])
  })

  it('envoie les destinataires, la durée et l’autorisation du PDF, puis repart de zéro', async () => {
    const wrapper = await mountDialog()
    await wrapper.get('input[type=text]').setValue('Alex')
    await wrapper.get('input[type=email]').setValue('alex@example.org')
    await wrapper.get('select').setValue(90)
    await wrapper.get('input[type=checkbox]').setValue(true)
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([
      [
        {
          recipients: [{ name: 'Alex', email: 'alex@example.org' }],
          expires_in_days: 90,
          allow_download: true,
        },
      ],
    ])
    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    expect(wrapper.get<HTMLInputElement>('input[type=text]').element.value).toBe('')
  })
})
