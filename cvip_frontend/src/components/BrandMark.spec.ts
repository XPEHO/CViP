import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BrandMark from './BrandMark.vue'

describe('BrandMark', () => {
  it('lit le nom de l’application et de la société en deux mots séparés', () => {
    const wrapper = mount(BrandMark)
    expect(wrapper.get('.brand__name').text()).toBe('CVthèque XPEHO')
  })

  it('affiche le logo de l’application, lu « CViP » par les lecteurs d’écran', () => {
    const wrapper = mount(BrandMark)
    const logo = wrapper.get('img.brand__logo')
    expect(logo.attributes('src')).toBe('/cvip-logo.svg')
    expect(logo.attributes('alt')).toBe('CViP')
  })
})
