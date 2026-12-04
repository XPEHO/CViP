import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { emptyDraft } from '@/services/training'
import type { TrainingDraft } from '@/services/training'
import TrainingEntryForm from './TrainingEntryForm.vue'

/** Mounts the panel on a draft kept in `draft`. */
function mountForm(
  initial: TrainingDraft = emptyDraft(),
  props: { editing?: boolean; suggest?: (query: string) => Promise<string[]> } = {},
) {
  const draft = reactive(initial)
  const wrapper = mount(TrainingEntryForm, {
    attachTo: document.body,
    props: {
      modelValue: draft,
      editing: props.editing ?? false,
      pending: false,
      suggest: props.suggest ?? (() => Promise.resolve([])),
    },
  })
  return { wrapper, draft }
}

/** Text of the label of a field. */
const labelOf = (wrapper: ReturnType<typeof mountForm>['wrapper'], id: string) =>
  wrapper.get(`label[for="${id}"]`).text()

describe('TrainingEntryForm', () => {
  it('saisit une certification : intitulé du catalogue, organisme et dates, vides = null', async () => {
    const { wrapper, draft } = mountForm()

    expect(wrapper.get('h2').text()).toBe('Ajouter une entrée')
    expect(labelOf(wrapper, 'training-title')).toBe('Intitulé (catalogue commun)')
    expect(wrapper.get('#training-title').attributes('required')).toBeDefined()
    expect(wrapper.find('#training-year').exists()).toBe(false)

    await wrapper.get('#training-title').setValue('Certification fictive')
    await wrapper.get('#training-organization').setValue('Organisme fictif')
    await wrapper.get('#training-obtained').setValue('2024-03-01')
    await wrapper.get('#training-expires').setValue('2027-03-01')
    await wrapper.get('#training-expires').setValue('')
    await wrapper.get('form').trigger('submit')

    expect(draft).toMatchObject({
      kind: 'certification',
      title: 'Certification fictive',
      organization: 'Organisme fictif',
      obtained_on: '2024-03-01',
      expires_on: null,
    })
    expect(wrapper.emitted('submit')).toHaveLength(1)
    wrapper.unmount()
  })

  it('propose les certifications du catalogue, pas pour un diplôme', async () => {
    const suggest = vi
      .fn<(query: string) => Promise<string[]>>()
      .mockResolvedValue(['Certification fictive'])
    const { wrapper } = mountForm(emptyDraft(), { suggest })

    await wrapper.get('#training-title').setValue('Cert')
    await flushPromises()
    expect(suggest).toHaveBeenCalledWith('Cert')
    expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual([
      'Certification fictive',
    ])

    suggest.mockClear()
    await wrapper.get('#training-kind').setValue('degree')
    await wrapper.get('#training-title').setValue('Mast')
    await flushPromises()
    expect(suggest).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('saisit un diplôme : établissement et année, sans dates', async () => {
    const { wrapper, draft } = mountForm()

    await wrapper.get('#training-kind').setValue('degree')

    expect(labelOf(wrapper, 'training-title')).toBe('Diplôme')
    expect(labelOf(wrapper, 'training-organization')).toBe('Établissement')
    expect(wrapper.find('#training-obtained').exists()).toBe(false)
    await wrapper.get('#training-year').setValue('2014')
    expect(draft.year).toBe(2014)
    await wrapper.get('#training-year').setValue('')
    expect(draft.year).toBeNull()
    wrapper.unmount()
  })

  it('refuse une expiration antérieure à l’obtention et le dit en texte', async () => {
    const { wrapper } = mountForm({ ...emptyDraft(), obtained_on: '2024-03-01' })
    const expiry = wrapper.get('#training-expires')
    expect(expiry.attributes('min')).toBe('2024-03-01')

    await expiry.setValue('2024-02-29')

    const message = 'La date d’expiration ne peut pas précéder la date d’obtention.'
    expect(wrapper.get('#training-dates-error').text()).toBe(message)
    expect(expiry.attributes('aria-invalid')).toBe('true')
    expect(expiry.attributes('aria-describedby')).toBe('training-dates-error')
    expect((expiry.element as HTMLInputElement).validationMessage).toBe(message)

    await expiry.setValue('2024-03-01')

    expect(wrapper.find('#training-dates-error').exists()).toBe(false)
    expect((expiry.element as HTMLInputElement).validity.valid).toBe(true)
    wrapper.unmount()
  })

  it('en modification, garde le type et propose d’annuler', async () => {
    const { wrapper } = mountForm(
      { ...emptyDraft('degree'), title: 'Master fictif' },
      { editing: true },
    )

    expect(wrapper.get('h2').text()).toBe('Modifier l’entrée')
    expect(wrapper.get('#training-kind').attributes('disabled')).toBeDefined()
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Annuler')!
      .trigger('click')

    expect(wrapper.emitted('cancel')).toHaveLength(1)
    wrapper.unmount()
  })
})
