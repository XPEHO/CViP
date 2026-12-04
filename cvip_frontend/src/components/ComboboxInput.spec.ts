import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import ComboboxInput from './ComboboxInput.vue'

/** Mounts the field bound to a model, with the given suggestion source. */
function mountField(suggest: (query: string) => Promise<string[]>, initial = '') {
  const model = ref(initial)
  const wrapper = mount(ComboboxInput, {
    attachTo: document.body,
    props: {
      id: 'skill-0',
      suggest,
      required: true,
      modelValue: initial,
      'onUpdate:modelValue': (value: string) => {
        model.value = value
        void wrapper.setProps({ modelValue: value })
      },
    },
  })
  return { wrapper, model, input: wrapper.get('input') }
}

/** Types a text in the field and waits for the suggestions. */
async function type(input: ReturnType<typeof mountField>['input'], text: string) {
  await input.setValue(text)
  await flushPromises()
}

describe('ComboboxInput', () => {
  it('est un combobox ARIA fermé au départ', () => {
    const { input, wrapper } = mountField(() => Promise.resolve([]))
    expect(input.attributes('role')).toBe('combobox')
    expect(input.attributes('aria-autocomplete')).toBe('list')
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBe('skill-0-suggestions')
    expect(input.attributes('required')).toBeDefined()
    expect(wrapper.get('[role="listbox"]').isVisible()).toBe(false)
    wrapper.unmount()
  })

  it('propose les éléments du référentiel pendant la saisie', async () => {
    const suggest = vi
      .fn<(q: string) => Promise<string[]>>()
      .mockResolvedValue(['TypeScript', 'Type ORM'])
    const { input, wrapper, model } = mountField(suggest)
    await type(input, ' Typ ')

    expect(suggest).toHaveBeenCalledWith('Typ')
    expect(model.value).toBe(' Typ ')
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual([
      'TypeScript',
      'Type ORM',
    ])
    wrapper.unmount()
  })

  it('se choisit au clavier : flèches puis Entrée', async () => {
    const { input, wrapper, model } = mountField(() => Promise.resolve(['TypeScript', 'Type ORM']))
    await type(input, 'Typ')

    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toBe('skill-0-option-1')
    expect(wrapper.get('#skill-0-option-1').attributes('aria-selected')).toBe('true')
    await input.trigger('keydown', { key: 'ArrowUp' })
    await input.trigger('keydown', { key: 'Enter' })

    expect(model.value).toBe('TypeScript')
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
    wrapper.unmount()
  })

  it('Échap ferme la liste sans changer la saisie', async () => {
    const { input, model, wrapper } = mountField(() => Promise.resolve(['TypeScript']))
    await type(input, 'Typ')
    await input.trigger('keydown', { key: 'Escape' })

    expect(input.attributes('aria-expanded')).toBe('false')
    expect(model.value).toBe('Typ')
    wrapper.unmount()
  })

  it('se choisit à la souris', async () => {
    const { input, model, wrapper } = mountField(() => Promise.resolve(['TypeScript']))
    await type(input, 'Typ')
    await wrapper.get('[role="option"]').trigger('click')

    expect(model.value).toBe('TypeScript')
    expect(input.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('reste un champ libre si le référentiel ne répond pas', async () => {
    const { input, model, wrapper } = mountField(() => Promise.reject(new Error('réseau')))
    await type(input, 'Nouvelle compétence')

    expect(model.value).toBe('Nouvelle compétence')
    expect(input.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('ne demande rien pour une saisie vide et ignore une réponse dépassée', async () => {
    let answerFirst: (names: string[]) => void = () => {}
    const suggest = vi
      .fn<(q: string) => Promise<string[]>>()
      .mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce(['Vue.js'])
    const { input, wrapper } = mountField(suggest)

    await type(input, '   ')
    expect(suggest).not.toHaveBeenCalled()
    await input.setValue('V')
    await type(input, 'Vu')
    answerFirst(['Vagrant'])
    await flushPromises()

    expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual(['Vue.js'])
    wrapper.unmount()
  })

  it('porte un message de validité et une description sur le champ', async () => {
    const wrapper = mount(ComboboxInput, {
      props: {
        id: 'skill-name',
        suggest: () => Promise.resolve([]),
        modelValue: 'Vue.js',
        validity: 'Déjà déclarée.',
        describedBy: 'skill-name-error',
      },
    })
    const input = wrapper.get<HTMLInputElement>('input')
    expect(input.element.validity.customError).toBe(true)
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe('skill-name-error')

    await wrapper.setProps({ validity: '' })

    expect(input.element.validity.valid).toBe(true)
    expect(input.attributes('aria-invalid')).toBeUndefined()
  })
})
