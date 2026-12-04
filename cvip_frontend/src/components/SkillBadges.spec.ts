import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SkillBadges from './SkillBadges.vue'

describe('SkillBadges', () => {
  it('montre toutes les compétences quand il y en a 3 ou moins', () => {
    const wrapper = mount(SkillBadges, { props: { skills: ['A', 'B', 'C'] } })
    expect(wrapper.findAll('li').map((li) => li.text())).toEqual(['A', 'B', 'C'])
  })

  it('montre les 3 premières puis le nombre des autres, lisible au lecteur d’écran', () => {
    const wrapper = mount(SkillBadges, {
      props: { skills: ['A', 'B', 'C', 'D', 'E'] },
    })
    const items = wrapper.findAll('li')
    expect(items.map((li) => li.text()).slice(0, 3)).toEqual(['A', 'B', 'C'])
    const more = items[3]!
    expect(more.get('[aria-hidden="true"]').text()).toBe('+2')
    expect(more.get('.visually-hidden').text()).toBe('et 2 autres compétences')
  })

  it('accorde « autre » au singulier', () => {
    const wrapper = mount(SkillBadges, { props: { skills: ['A', 'B', 'C', 'D'] } })
    expect(wrapper.get('.visually-hidden').text()).toBe('et 1 autre compétence')
  })

  it('affiche un tiret sans compétence', () => {
    const wrapper = mount(SkillBadges, { props: { skills: [] } })
    expect(wrapper.find('ul').exists()).toBe(false)
    expect(wrapper.text()).toBe('—')
  })
})
