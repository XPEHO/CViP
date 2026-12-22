import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import SkillPicker from './SkillPicker.vue'

/** Mounts the picker with a model that follows its updates. */
function mountPicker(skills: string[] = []) {
  const wrapper = mount(SkillPicker, {
    props: {
      id: 'skill',
      label: 'Compétences',
      suggest: async () => ['Vue.js'],
      modelValue: skills,
      'onUpdate:modelValue': (value: string[]) => wrapper.setProps({ modelValue: value }),
    },
    attachTo: document.body,
  })
  return wrapper
}

describe('SkillPicker', () => {
  it('ajoute la compétence saisie avec Entrée, sans envoyer le formulaire, et garde le focus', async () => {
    const wrapper = mountPicker()
    const input = wrapper.get('input')
    await input.setValue(' Node.js ')
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    input.element.dispatchEvent(event)
    await flushPromises()

    expect(event.defaultPrevented).toBe(true)
    expect(wrapper.props('modelValue')).toEqual(['Node.js'])
    expect(input.element.value).toBe('')
    expect(document.activeElement).toBe(input.element)
  })

  it('laisse d’abord Entrée choisir la suggestion en surbrillance', async () => {
    const wrapper = mountPicker()
    const input = wrapper.get('input')
    await input.setValue('vu')
    await flushPromises()
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'Enter' })
    expect(input.element.value).toBe('Vue.js')
    expect(wrapper.props('modelValue')).toEqual([])
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.props('modelValue')).toEqual(['Vue.js'])
  })

  it('ignore un doublon à la casse près et retire une compétence', async () => {
    const wrapper = mountPicker(['Vue.js', 'Java'])
    await wrapper.get('input').setValue('VUE.JS')
    await wrapper.get('.picker__add').trigger('click')
    expect(wrapper.props('modelValue')).toEqual(['Vue.js', 'Java'])
    await wrapper.get('button[aria-label="Retirer Java"]').trigger('click')
    expect(wrapper.props('modelValue')).toEqual(['Vue.js'])
  })
})
