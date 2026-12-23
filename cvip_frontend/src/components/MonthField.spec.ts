import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MonthField from './MonthField.vue'

/** Field holding `modelValue`, whose changes come back to it as a parent would send them. */
function mountField(modelValue = '') {
  const wrapper = mount(MonthField, {
    props: {
      id: 'start',
      label: 'Début',
      modelValue,
      'onUpdate:modelValue': (value: string) => void wrapper.setProps({ modelValue: value }),
    },
  })
  return wrapper
}

const month = (wrapper: ReturnType<typeof mountField>) => wrapper.get('select')
const year = (wrapper: ReturnType<typeof mountField>) => wrapper.get('input')
const emitted = (wrapper: ReturnType<typeof mountField>) =>
  wrapper.emitted<[string]>('update:modelValue')?.map(([value]) => value) ?? []

describe('MonthField', () => {
  it('montre le mois et l’année de la date, sans toucher à son jour', () => {
    const wrapper = mountField('2020-09-15')

    expect((month(wrapper).element as HTMLSelectElement).value).toBe('09')
    expect((year(wrapper).element as HTMLInputElement).value).toBe('2020')
    expect(emitted(wrapper)).toEqual([])
  })

  it('ne donne une date qu’une fois le mois et l’année complets, au premier du mois', async () => {
    const wrapper = mountField()

    await month(wrapper).setValue('03')
    await year(wrapper).setValue('202')
    expect(emitted(wrapper).at(-1) ?? '').toBe('')
    await year(wrapper).setValue('2021')

    expect(emitted(wrapper).at(-1)).toBe('2021-03-01')
    // Still as typed, once the date came back from the parent.
    expect((year(wrapper).element as HTMLInputElement).value).toBe('2021')
  })

  it('suit la date changée ailleurs, par « Annuler » par exemple', async () => {
    const wrapper = mountField('2020-09-01')

    await wrapper.setProps({ modelValue: '2018-02-01' })

    expect((month(wrapper).element as HTMLSelectElement).value).toBe('02')
    expect((year(wrapper).element as HTMLInputElement).value).toBe('2018')
  })

  it('nomme chacun de ses deux champs', () => {
    const wrapper = mountField()

    expect(wrapper.get('legend').text()).toBe('Début')
    expect(month(wrapper).attributes('aria-label')).toBe('Début, mois')
    expect(year(wrapper).attributes('aria-label')).toBe('Début, année')
  })
})
