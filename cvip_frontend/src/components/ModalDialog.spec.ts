import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import ModalDialog from './ModalDialog.vue'

enableAutoUnmount(afterEach)

/** Window attached to the page, next to the button that opens it. */
function mountDialog(props: { open?: boolean; layout?: 'center' | 'wide' | 'side' } = {}) {
  return mount(ModalDialog, {
    attachTo: document.body,
    props: { open: false, title: 'Nouveau contact', ...props },
    slots: { default: '<input id="nom" />', actions: '<button>Ajouter</button>' },
  })
}

describe('ModalDialog', () => {
  it('s’ouvre sur son premier champ, nommée par son titre', async () => {
    const wrapper = mountDialog()
    await wrapper.setProps({ open: true })
    await flushPromises()

    const dialog = wrapper.get('dialog')
    expect(dialog.attributes('open')).toBeDefined()
    expect(dialog.attributes('aria-labelledby')).toBe(wrapper.get('h2').attributes('id'))
    expect(document.activeElement?.id).toBe('nom')
  })

  it('peut être montée déjà ouverte, en panneau', async () => {
    const wrapper = mountDialog({ open: true, layout: 'side' })
    await flushPromises()
    expect(wrapper.get('dialog').attributes('open')).toBeDefined()
    expect(wrapper.get('dialog').classes()).toContain('dialog--side')
  })

  it('demande sa fermeture par le bouton ou Échap', async () => {
    const wrapper = mountDialog({ open: true })
    await wrapper.get('button[aria-label=Fermer]').trigger('click')
    await wrapper.get('dialog').trigger('cancel')
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('prévient la page quand le navigateur la ferme de lui-même', async () => {
    const wrapper = mountDialog({ open: true })
    await wrapper.get('dialog').trigger('close')
    expect(wrapper.emitted('close')).toBeUndefined()

    wrapper.get<HTMLDialogElement>('dialog').element.close()
    await wrapper.get('dialog').trigger('close')
    expect(wrapper.emitted('close')).toHaveLength(1)

    await wrapper.setProps({ open: false })
    await wrapper.get('dialog').trigger('close')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('rend le focus au bouton d’origine, même si le navigateur ne le lui avait pas donné', async () => {
    const wrapper = mountDialog()
    const button = document.createElement('button')
    document.body.append(button)
    button.click()
    expect(document.activeElement).toBe(document.body)

    await wrapper.setProps({ open: true })
    await flushPromises()
    await wrapper.setProps({ open: false })
    expect(document.activeElement).toBe(button)
    button.remove()
  })

  it('rend le focus au bouton cliqué quand le navigateur l’a donné à ce qui l’entoure', async () => {
    const page = document.createElement('main')
    page.tabIndex = -1
    const button = document.createElement('button')
    page.append(button)
    document.body.append(page)
    const wrapper = mountDialog()
    button.click()
    page.focus()

    await wrapper.setProps({ open: true })
    await flushPromises()
    await wrapper.setProps({ open: false })

    expect(document.activeElement).toBe(button)
    page.remove()
  })

  it('rend le focus au contenu de la page quand le bouton d’origine a disparu', async () => {
    const page = document.createElement('main')
    page.id = 'contenu'
    page.tabIndex = -1
    const button = document.createElement('button')
    document.body.append(page, button)
    const wrapper = mountDialog()
    button.focus()

    await wrapper.setProps({ open: true })
    await flushPromises()
    button.remove()
    await wrapper.setProps({ open: false })

    expect(document.activeElement).toBe(page)
    page.remove()
  })
})
