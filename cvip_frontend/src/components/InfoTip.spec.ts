import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import InfoTip from './InfoTip.vue'

enableAutoUnmount(afterEach)

const mountTip = () =>
  mount(InfoTip, {
    attachTo: document.body,
    props: { id: 'tip', label: 'Aide : ville', text: 'Elle n’est pas sur le CV.' },
  })

type Wrapper = ReturnType<typeof mountTip>

const shown = (wrapper: Wrapper) => wrapper.get('[role="tooltip"]').classes('tip__text--open')
const over = (wrapper: Wrapper, pointerType = 'mouse') =>
  wrapper.get('.tip__zone').trigger('pointerenter', { pointerType })
const out = (wrapper: Wrapper) => wrapper.get('.tip__zone').trigger('pointerleave')

describe('InfoTip', () => {
  it('reste ouverte tant que la souris est dessus, même le focus parti', async () => {
    const wrapper = mountTip()

    await over(wrapper)
    await wrapper.get('button').trigger('click')
    // A click on the text takes the focus from the button.
    await wrapper.get('button').trigger('blur')
    expect(shown(wrapper)).toBe(true)

    await out(wrapper)
    expect(shown(wrapper)).toBe(false)
  })

  it('reste ouverte tant que le bouton a le focus, même la souris sortie', async () => {
    const wrapper = mountTip()

    await wrapper.get('button').trigger('focus')
    await over(wrapper)
    await out(wrapper)
    expect(shown(wrapper)).toBe(true)

    await wrapper.get('button').trigger('blur')
    expect(shown(wrapper)).toBe(false)
  })

  it('se ferme avec Échap, et se rouvre d’un clic sur le bouton', async () => {
    const wrapper = mountTip()
    await wrapper.get('button').trigger('click')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(shown(wrapper)).toBe(false)

    await wrapper.get('button').trigger('click')
    expect(shown(wrapper)).toBe(true)
  })

  it('ne suit que le focus au toucher, pour se fermer en touchant ailleurs', async () => {
    const wrapper = mountTip()

    await over(wrapper, 'touch')
    await wrapper.get('button').trigger('click')
    expect(shown(wrapper)).toBe(true)

    await wrapper.get('button').trigger('blur')
    expect(shown(wrapper)).toBe(false)
  })
})
