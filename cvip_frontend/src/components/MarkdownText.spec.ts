import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MarkdownText from './MarkdownText.vue'

/** Mounts a Markdown text. */
const mountText = (text: string) => mount(MarkdownText, { props: { text } })

describe('MarkdownText', () => {
  it('dessine une vraie liste après son paragraphe', () => {
    const wrapper = mountText('Refonte du portail :\n\n- comptes\n- crédit en ligne')
    expect(wrapper.get('p').text()).toBe('Refonte du portail :')
    expect(wrapper.findAll('ul > li').map((item) => item.text())).toEqual([
      'comptes',
      'crédit en ligne',
    ])
  })

  it('garde les retours à la ligne, le gras et l’italique', () => {
    const wrapper = mountText('Un **grand** projet\net *rapide*.')
    expect(wrapper.get('p').element.textContent).toBe('Un grand projetet rapide.')
    expect(wrapper.findAll('br')).toHaveLength(1)
    expect(wrapper.get('strong').text()).toBe('grand')
    expect(wrapper.get('em').text()).toBe('rapide')
  })

  it('affiche le HTML comme du texte', () => {
    const wrapper = mountText('<img src=x onerror=alert(1)>')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('<img src=x onerror=alert(1)>')
  })
})
