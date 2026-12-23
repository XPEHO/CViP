import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import CopyButton from './CopyButton.vue'

const writeText = vi.fn<(text: string) => Promise<void>>()

/** Mounts the button that copies the link of Alex. */
const mountButton = () =>
  mount(CopyButton, {
    props: { text: 'https://exemple.test/p/1', label: 'Copier le lien', owner: 'Alex' },
  })

describe('CopyButton', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    writeText.mockReset().mockResolvedValue()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('dit « Copié » sur le bouton, l’annonce, puis reprend son libellé', async () => {
    const wrapper = mountButton()
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Copier le lien de Alex')

    await button.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('https://exemple.test/p/1')
    expect(wrapper.get('.copy__text:not(.copy__text--off)').text()).toBe('Copié')
    expect(button.attributes('aria-label')).toBe('Copié : Copier le lien de Alex')
    expect(wrapper.get('output').text()).toBe('Copié')

    vi.advanceTimersByTime(2500)
    await flushPromises()
    expect(wrapper.get('.copy__text:not(.copy__text--off)').text()).toBe('Copier le lien')
    expect(wrapper.get('output').text()).toBe('')
  })

  it('laisse affiché le refus du navigateur', async () => {
    writeText.mockRejectedValue(new Error('refus'))
    const wrapper = mountButton()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    vi.advanceTimersByTime(10_000)
    await flushPromises()
    expect(wrapper.get('.copy-refused').text()).toContain('Copie refusée par le navigateur')
    expect(wrapper.get('.copy__text:not(.copy__text--off)').text()).toBe('Copier le lien')
  })
})
