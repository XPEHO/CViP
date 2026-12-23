import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as certificationsApi from '@/api/referentials/certifications.api'
import { emptyDraft } from '@/services/training'
import type { TrainingDraft } from '@/services/training'
import TrainingDialog from './TrainingDialog.vue'

vi.mock('@/api/referentials/certifications.api')

enableAutoUnmount(afterEach)

/** Mounts the window on this entry. */
function mountDialog(entry: TrainingDraft = emptyDraft()) {
  return mount(TrainingDialog, {
    attachTo: document.body,
    props: { entry, editing: false, pending: false, error: null },
  })
}

/** Entry the window asked to save. */
const saved = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.emitted<[TrainingDraft]>('save')?.[0]?.[0]

describe('TrainingDialog', () => {
  it('saisit une certification, un champ vidé valant rien', async () => {
    const wrapper = mountDialog()

    await wrapper.get('#training-title').setValue('Certification fictive')
    await wrapper.get('#training-organization').setValue('Organisme fictif')
    await wrapper.get('#training-obtained').setValue('2024-03-01')
    await wrapper.get('#training-expires').setValue('2027-03-01')
    await wrapper.get('#training-expires').setValue('')
    await wrapper.get('form').trigger('submit')

    expect(saved(wrapper)).toMatchObject({
      title: 'Certification fictive',
      organization: 'Organisme fictif',
      obtained_on: '2024-03-01',
      expires_on: null,
    })
  })

  it('propose les certifications du catalogue, pas pour un diplôme', async () => {
    vi.mocked(certificationsApi.suggestCertifications).mockResolvedValue([
      { id: 'c1', name: 'Certification fictive', organization: null },
    ])
    const certification = mountDialog()
    await certification.get('#training-title').setValue('Cert')
    await flushPromises()
    expect(certification.findAll('[role="option"]').map((o) => o.text())).toEqual([
      'Certification fictive',
    ])

    vi.mocked(certificationsApi.suggestCertifications).mockClear()
    const degree = mountDialog(emptyDraft('degree'))
    await degree.get('#training-title').setValue('Mast')
    await flushPromises()

    expect(certificationsApi.suggestCertifications).not.toHaveBeenCalled()
    expect(degree.find('#training-obtained').exists()).toBe(false)
    expect(degree.get('label[for="training-organization"]').text()).toBe('École')
  })

  it('refuse une expiration antérieure à l’obtention et le dit en texte', async () => {
    const wrapper = mountDialog({ ...emptyDraft(), obtained_on: '2024-03-01' })
    const expiry = wrapper.get('#training-expires')

    await expiry.setValue('2024-02-29')

    const message = 'La date d’expiration ne peut pas précéder la date d’obtention.'
    expect(wrapper.get('#training-dates-error').text()).toBe(message)
    expect(expiry.attributes('aria-describedby')).toBe('training-dates-error')
    expect((expiry.element as HTMLInputElement).validationMessage).toBe(message)
    await expiry.setValue('2024-03-01')
    expect(wrapper.find('#training-dates-error').exists()).toBe(false)
  })
})
