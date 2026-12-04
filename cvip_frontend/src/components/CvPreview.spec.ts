import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import CvPreview from './CvPreview.vue'

enableAutoUnmount(afterEach)

describe('CvPreview', () => {
  it('n’affiche rien tant qu’il n’y a pas de rendu', () => {
    const wrapper = mount(CvPreview, { props: { html: null, title: 'Aperçu' } })

    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('isole le rendu dans un cadre sans script, avec un titre accessible', () => {
    const wrapper = mount(CvPreview, { props: { html: '<p>CV</p>', title: 'Aperçu du CV' } })

    const frame = wrapper.get('iframe')
    expect(frame.attributes('title')).toBe('Aperçu du CV')
    expect(frame.attributes('srcdoc')).toBe('<p>CV</p>')
    expect(frame.attributes('sandbox')).toBe('')
  })

  it('montre le focus quand il entre dans le cadre, et le retire quand il en sort', async () => {
    vi.useFakeTimers()
    const wrapper = mount(CvPreview, {
      props: { html: '<p>CV</p>', title: 'Aperçu du CV' },
      attachTo: document.body,
    })
    const frame = wrapper.get('iframe')

    // What the browser does when the keyboard enters the frame's document.
    const active = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(frame.element)
    window.dispatchEvent(new Event('blur'))
    await vi.runAllTimersAsync()
    expect(frame.classes()).toContain('cv-preview--focused')

    active.mockReturnValue(document.body)
    document.body.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(frame.classes()).not.toContain('cv-preview--focused')
    vi.useRealTimers()
    active.mockRestore()
  })
})
