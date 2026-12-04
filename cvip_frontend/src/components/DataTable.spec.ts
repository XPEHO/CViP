import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import DataTable from './DataTable.vue'

describe('DataTable', () => {
  it('nomme le tableau et son cadre défilant, atteignable au clavier', () => {
    const wrapper = mount(DataTable, {
      props: { caption: 'Comptes' },
      slots: {
        head: '<tr><th scope="col">Utilisateur</th></tr>',
        default: '<tr><td>camille@example.org</td></tr>',
      },
    })

    const frame = wrapper.get('.table-scroll')
    expect(frame.element.tagName).toBe('SECTION')
    expect(frame.attributes('aria-label')).toBe('Comptes')
    expect(frame.attributes('tabindex')).toBe('0')
    expect(wrapper.get('caption').text()).toBe('Comptes')
    expect(wrapper.get('thead th').text()).toBe('Utilisateur')
    expect(wrapper.get('tbody td').text()).toBe('camille@example.org')
  })
})
