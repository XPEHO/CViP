import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import CvPreviewButton from './CvPreviewButton.vue'

enableAutoUnmount(afterEach)

/** Mounts the button with a loader of the rendering. */
const mountButton = (load: () => Promise<string | null>) =>
  mount(CvPreviewButton, {
    props: { label: 'Prévisualiser en HTML', title: 'Aperçu du CV', load },
    attachTo: document.body,
  })

describe('CvPreviewButton', () => {
  it('charge le rendu et l’ouvre en grand dans une fenêtre modale, en un clic', async () => {
    const load = vi.fn<() => Promise<string | null>>().mockResolvedValue('<p>CV</p>')
    const wrapper = mountButton(load)
    const dialog = wrapper.get('dialog')
    expect(dialog.attributes('open')).toBeUndefined()
    expect(dialog.find('iframe').exists()).toBe(false)

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(load).toHaveBeenCalledOnce()
    expect(dialog.attributes('open')).toBeDefined()
    expect(dialog.attributes('aria-label')).toBe('Aperçu du CV')
    const frame = dialog.get('iframe')
    expect(frame.attributes('title')).toBe('Aperçu du CV')
    expect(frame.attributes('srcdoc')).toBe('<p>CV</p>')
    expect(frame.attributes('sandbox')).toBe('')
  })

  it('rend le document focalisable, pour le faire défiler au clavier', async () => {
    const wrapper = mountButton(() => Promise.resolve('<html><body><p>CV</p></body></html>'))

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.get('dialog iframe').attributes('srcdoc')).toBe(
      '<html><body tabindex="0"><p>CV</p></body></html>',
    )
  })

  it('se referme et rend le focus au bouton', async () => {
    const wrapper = mountButton(() => Promise.resolve('<p>CV</p>'))
    const button = wrapper.get('button')
    await button.trigger('click')
    await flushPromises()

    await wrapper.get('dialog button').trigger('click')

    expect(wrapper.get('dialog').attributes('open')).toBeUndefined()
    expect(wrapper.find('dialog iframe').exists()).toBe(false)
    expect(document.activeElement).toBe(button.element)
  })

  it('n’ouvre rien quand le rendu n’a pas pu être chargé', async () => {
    const wrapper = mountButton(() => Promise.resolve(null))

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.get('dialog').attributes('open')).toBeUndefined()
  })
})
