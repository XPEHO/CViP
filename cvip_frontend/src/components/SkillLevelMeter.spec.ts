import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SkillLevelMeter from './SkillLevelMeter.vue'

describe('SkillLevelMeter', () => {
  it('dessine le niveau en pastilles et l’écrit en texte', () => {
    const wrapper = mount(SkillLevelMeter, {
      props: { level: 4, labels: new Map([[4, 'Confirmé']]) },
    })
    const dots = wrapper.get('[aria-hidden="true"]').findAll('span')
    expect(dots).toHaveLength(5)
    expect(dots.filter((dot) => dot.classes('meter__dot--on'))).toHaveLength(4)
    expect(wrapper.get('.meter__text').text()).toBe('Confirmé')
  })

  it('écrit qu’un niveau n’est pas précisé, sans pastille pleine', () => {
    const wrapper = mount(SkillLevelMeter, { props: { level: null, labels: new Map() } })
    expect(wrapper.findAll('.meter__dot--on')).toHaveLength(0)
    expect(wrapper.get('.meter__text').text()).toBe('Niveau non précisé')
  })
})
