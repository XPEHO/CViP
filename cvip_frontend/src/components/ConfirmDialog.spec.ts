import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import ConfirmDialog from './ConfirmDialog.vue'

/** Mounts an open dialog with its labels. */
function mountDialog(open = true) {
  return mount(ConfirmDialog, {
    attachTo: document.body,
    props: {
      open,
      title: 'Quitter sans enregistrer ?',
      confirmLabel: 'Quitter sans enregistrer',
      cancelLabel: 'Rester sur la page',
    },
    slots: { default: 'Vos modifications seront perdues.' },
  })
}

describe('ConfirmDialog', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('est une boîte de dialogue nommée par son titre, fermée par défaut', async () => {
    const wrapper = mountDialog(false)
    const dialog = wrapper.get('dialog')
    expect(dialog.attributes('open')).toBeUndefined()
    expect(dialog.attributes('aria-labelledby')).toBe(wrapper.get('h2').attributes('id'))

    await wrapper.setProps({ open: true })

    expect(dialog.attributes('open')).toBeDefined()
    expect(wrapper.text()).toContain('Vos modifications seront perdues.')
  })

  it('donne le focus au choix sans risque', async () => {
    const wrapper = mountDialog(false)
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(document.activeElement?.textContent?.trim()).toBe('Rester sur la page')
  })

  it('émet le choix de l’utilisateur, Échap valant une annulation', async () => {
    const wrapper = mountDialog()
    const [confirm, cancel] = wrapper.findAll('button').reverse()
    await confirm!.trigger('click')
    await cancel!.trigger('click')
    await wrapper.get('dialog').trigger('cancel')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.emitted('cancel')).toHaveLength(2)
  })

  it('dit pourquoi l’action a été refusée, et ne la redemande pas pendant qu’elle court', async () => {
    const wrapper = mountDialog()
    await wrapper.setProps({ error: 'Serveur injoignable.', pending: true })
    expect(wrapper.get('[role=alert]').text()).toBe('Serveur injoignable.')
    const [confirm] = wrapper.findAll('button').reverse()
    expect(confirm!.attributes('disabled')).toBeDefined()
  })
})
