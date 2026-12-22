import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import * as certificationsApi from '@/api/referentials/certifications.api'
import { ApiError } from '@/api/core/api-error'
import { useSessionStore } from '@/stores/session'
import MyTrainingView from './MyTrainingView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/referentials/certifications.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Fictitious CV with one degree and one expired certification. */
function cv(): CvContent {
  return {
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: '',
    years_of_experience: null,
    summary: '',
    ai_expertise: '',
    skills: [],
    languages: [],
    education: [{ degree: 'Master fictif', school: 'Université fictive', year: 2014 }],
    certifications: [
      {
        title: 'Certification ancienne',
        organization: 'Organisme fictif',
        obtained_on: '2019-05-01',
        expires_on: '2022-05-01',
      },
    ],
    experiences: [],
    sectors: [],
    interests: '',
  }
}

/** Mounts the page for a consultant and waits for the CV. */
async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'camille@example.org',
    name: null,
    roles: ['consultant'],
    consultant_id: 'c1',
    must_change_password: false,
    capabilities: [],
  }
  const wrapper = mount(MyTrainingView, { attachTo: document.body, global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

/** Content sent by the last save. */
const lastSaved = () => vi.mocked(cvApi.saveMasterCv).mock.lastCall![1]

describe('MyTrainingView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: cv(),
      updated_at: '',
      confirmed_at: null,
    })
    vi.mocked(cvApi.saveMasterCv).mockImplementation((_, content) =>
      Promise.resolve({ content, updated_at: '', confirmed_at: null }),
    )
  })

  it('compte les diplômes, les certifications et celles qui ont expiré, puis les liste', async () => {
    const wrapper = await mountPage()

    const tiles = wrapper
      .findAll('.tile')
      .map((tile) => `${tile.get('dt').text()} ${tile.get('dd').text()}`)
    expect(tiles).toEqual([
      'Diplômes 1',
      'Formations continues et certifications 1',
      'Expirées 1',
      'Expirent sous 90 jours 0',
    ])
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(cvApi.getMasterCv).toHaveBeenCalledWith('c1')
    wrapper.unmount()
  })

  it('ajoute une certification au CV maître et vide le panneau', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#training-title').setValue('Certification fictive')
    await wrapper.get('#training-obtained').setValue('2025-01-15')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.saveMasterCv).toHaveBeenCalledWith('c1', expect.anything())
    expect(lastSaved().certifications[1]).toEqual({
      title: 'Certification fictive',
      organization: null,
      obtained_on: '2025-01-15',
      expires_on: null,
    })
    expect(wrapper.get('output').text()).toBe('Entrée ajoutée.')
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect((wrapper.get('#training-title').element as HTMLInputElement).value).toBe('')
    wrapper.unmount()
  })

  it('modifie une entrée en place, le panneau prérempli et le champ focalisé', async () => {
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Modifier « Master fictif »"]').trigger('click')
    await flushPromises()
    const title = wrapper.get('#training-title')
    expect((title.element as HTMLInputElement).value).toBe('Master fictif')
    expect(document.activeElement?.id).toBe('training-title')
    await wrapper.get('#training-year').setValue('2015')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(lastSaved().education).toEqual([
      { degree: 'Master fictif', school: 'Université fictive', year: 2015 },
    ])
    expect(wrapper.get('output').text()).toBe('Entrée modifiée.')
    expect(wrapper.get('h2#training-form-title').text()).toBe('Ajouter une entrée')
    wrapper.unmount()
  })

  it('retire une entrée du CV maître', async () => {
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Retirer « Certification ancienne »"]').trigger('click')
    await flushPromises()

    expect(lastSaved().certifications).toEqual([])
    expect(lastSaved().education).toHaveLength(1)
    expect(wrapper.get('output').text()).toBe('Entrée retirée.')
    wrapper.unmount()
  })

  it('propose les intitulés du catalogue, sans doublon', async () => {
    vi.mocked(certificationsApi.suggestCertifications).mockResolvedValue([
      { id: '1', name: 'Architecte fictif', organization: 'Organisme A' },
      { id: '2', name: 'Architecte fictif', organization: 'Organisme B' },
    ])
    const wrapper = await mountPage()

    await wrapper.get('#training-title').setValue('Archi')
    await flushPromises()

    expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual(['Architecte fictif'])
    wrapper.unmount()
  })

  it('affiche l’erreur du serveur', async () => {
    vi.mocked(cvApi.getMasterCv).mockRejectedValue(
      new ApiError('NOT_FOUND', 404, 'CV introuvable.'),
    )
    const wrapper = await mountPage()

    expect(wrapper.get('output').text()).toBe('CV introuvable.')
    expect(wrapper.find('table').exists()).toBe(false)
    wrapper.unmount()
  })
})
