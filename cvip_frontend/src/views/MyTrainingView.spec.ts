import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import MyTrainingView from './MyTrainingView.vue'

vi.mock('@/api/cv/cv.api', async (original) => ({
  ...(await original<typeof cvApi>()),
  getMasterCv: vi.fn<typeof cvApi.getMasterCv>(),
  saveMasterCv: vi.fn<typeof cvApi.saveMasterCv>(),
}))
vi.mock('@/api/referentials/certifications.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: '',
  ai_expertise: '',
  skills: [],
  languages: [{ code: 'en', level: 'C1' }],
  education: [{ degree: 'Master fictif', school: 'École fictive', year: 2018 }],
  certifications: [
    {
      title: 'Certification expirée',
      organization: 'Organisme fictif',
      obtained_on: '2020-03-10',
      expires_on: '2023-03-10',
    },
  ],
  experiences: [],
  sectors: [],
  interests: '',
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
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: MyTrainingView }],
  })
  await router.push('/')
  await router.isReady()
  const wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Button found by its accessible name. */
const button = (wrapper: Wrapper, name: string) =>
  wrapper.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()) === name)!

/** Content sent by the last save. */
const saved = () => vi.mocked(cvApi.saveMasterCv).mock.lastCall![1]

/** Submits the form of the open window. */
async function submit(wrapper: Wrapper) {
  await wrapper.get('dialog[open] form').trigger('submit')
  await flushPromises()
}

enableAutoUnmount(afterEach)

describe('MyTrainingView', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: structuredClone(CONTENT),
      updated_at: 'v0',
      confirmed_at: null,
    })
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) => ({
      content: JSON.parse(JSON.stringify(content)) as CvContent,
      updated_at: 'v1',
      confirmed_at: null,
    }))
  })

  it('liste les diplômes, les certifications, dont celles expirées, et les langues', async () => {
    const wrapper = await mountPage()

    expect(wrapper.findAll('.training h2').map((title) => title.text())).toEqual([
      'Diplômes',
      'Certifications et formations continues',
      'Langues',
    ])
    const [degrees, certifications, languages] = wrapper.findAll('.training')
    expect(degrees!.text()).toContain('École fictive, 2018')
    expect(certifications!.text()).toContain('Expirée')
    expect(certifications!.text()).toContain('obtenue le 10/03/2020, expirée le 10/03/2023')
    expect(languages!.text()).toContain('C1, autonome')
  })

  it('signale une certification qui expire bientôt', async () => {
    const soon = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: {
        ...structuredClone(CONTENT),
        certifications: [
          { title: 'À renouveler', organization: null, obtained_on: null, expires_on: soon },
        ],
      },
      updated_at: 'v0',
      confirmed_at: null,
    })

    const wrapper = await mountPage()

    expect(wrapper.get('.badge').text()).toBe('Expire bientôt')
  })

  it('ajoute une certification dans une fenêtre, enregistrée à sa validation', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Ajouter une certification').trigger('click')
    await wrapper.get('#training-title').setValue('Certification fictive')
    await wrapper.get('#training-obtained').setValue('2025-01-15')
    await submit(wrapper)

    expect(saved().certifications[1]).toEqual({
      title: 'Certification fictive',
      organization: null,
      obtained_on: '2025-01-15',
      expires_on: null,
    })
    expect(useToast().current.value?.text).toBe('Enregistré')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })

  it('modifie un diplôme à sa place', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « Master fictif »').trigger('click')
    expect(wrapper.get('dialog[open] h2').text()).toBe('Modifier un diplôme')
    await wrapper.get('#training-year').setValue('2019')
    await submit(wrapper)

    expect(saved().education).toEqual([
      { degree: 'Master fictif', school: 'École fictive', year: 2019 },
    ])
  })

  it('retire une entrée après confirmation, avec de quoi annuler', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « Certification expirée »').trigger('click')
    await button(wrapper, 'Retirer de mon CV').trigger('click')
    expect(wrapper.get('dialog[open]').text()).toContain('Certification expirée quitte votre CV.')
    await button(wrapper, 'Retirer la certification').trigger('click')
    await flushPromises()

    expect(saved().certifications).toEqual([])
    await useToast().current.value?.undo?.()
    await flushPromises()
    expect(saved().certifications).toHaveLength(1)
  })

  it('ajoute une langue choisie dans la liste, et ne la propose pas deux fois', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Ajouter une langue').trigger('click')
    const choices = wrapper.findAll('#language-code option').map((option) => option.text())
    expect(choices).toContain('Espagnol')
    expect(choices).not.toContain('Anglais')
    await wrapper.get('#language-code').setValue('es')
    await wrapper.get('#language-level').setValue('B1')
    await submit(wrapper)

    expect(saved().languages).toEqual([
      { code: 'en', level: 'C1' },
      { code: 'es', level: 'B1' },
    ])
  })

  it('garde la fenêtre ouverte et dit pourquoi quand le serveur refuse', async () => {
    vi.mocked(cvApi.saveMasterCv).mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 400, 'Titre trop long.'),
    )
    const wrapper = await mountPage()

    await button(wrapper, 'Ajouter un diplôme').trigger('click')
    await wrapper.get('#training-title').setValue('Diplôme fictif')
    await submit(wrapper)

    expect(wrapper.get('dialog[open] [role="alert"]').text()).toBe('Titre trop long.')
    expect((wrapper.get('#training-title').element as HTMLInputElement).value).toBe(
      'Diplôme fictif',
    )
  })
})
