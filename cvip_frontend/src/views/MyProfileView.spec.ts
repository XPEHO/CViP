import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import RichTextField from '@/components/RichTextField.vue'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import MyProfileView from './MyProfileView.vue'

vi.mock('@/api/cv/cv.api', async (original) => ({
  ...(await original<typeof cvApi>()),
  getMasterCv: vi.fn<typeof cvApi.getMasterCv>(),
  saveMasterCv: vi.fn<typeof cvApi.saveMasterCv>(),
  saveCity: vi.fn<typeof cvApi.saveCity>(),
  listCities: vi.fn<typeof cvApi.listCities>(),
}))
vi.mock('@/api/referentials/sectors.api')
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
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: ['Santé'],
  interests: '',
}

/** Mounts the page for a consultant and waits for the CV. */
async function mountPage(path = '/') {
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
    routes: [{ path: '/', component: MyProfileView }],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Value of a field. */
const value = (wrapper: Wrapper, id: string) => (wrapper.get(id).element as HTMLInputElement).value

/** Saves the page. */
async function save(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

enableAutoUnmount(afterEach)

describe('MyProfileView', () => {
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
      city: 'Lille',
    })
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) => ({
      content: JSON.parse(JSON.stringify(content)) as CvContent,
      updated_at: 'v1',
      confirmed_at: null,
      city: 'Lille',
    }))
    vi.mocked(cvApi.saveCity).mockImplementation(async (_id, city) => ({ city: city || null }))
    vi.mocked(cvApi.listCities).mockResolvedValue(['Lille', 'Nantes'])
    vi.mocked(sectorsApi.listActiveSectors).mockResolvedValue([
      {
        id: 's1',
        name_fr: 'Banque',
        name_en: null,
        active: true,
        merged_into_id: null,
        consultant_count: 0,
      },
      {
        id: 's2',
        name_fr: 'Santé',
        name_en: null,
        active: true,
        merged_into_id: null,
        consultant_count: 0,
      },
    ])
  })

  it('présente le nom, sans le laisser modifier, et les valeurs du CV', async () => {
    const wrapper = await mountPage()

    expect(wrapper.get('h1').text()).toBe('Profil')
    expect(value(wrapper, '#profile-name')).toBe('Camille Exemple')
    expect(wrapper.get('#profile-name').attributes('readonly')).toBeDefined()
    expect(wrapper.text()).not.toContain('Il vient de votre compte')
    expect(value(wrapper, '#profile-title')).toBe('Développeuse')
    expect(value(wrapper, '#profile-city')).toBe('Lille')
    expect(wrapper.findAll('#profile-cities option').map((o) => o.attributes('value'))).toEqual([
      'Lille',
      'Nantes',
    ])
  })

  it('place le curseur dans « Expertise IA » quand « Mon CV » y mène', async () => {
    await mountPage('/#ai-expertise')
    await new Promise((resolve) => requestAnimationFrame(resolve))

    expect(document.activeElement?.id).toBe('ai-expertise')
  })

  it('enregistre le titre, les années, la synthèse, l’Expertise IA et les intérêts', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#profile-title').setValue('Architecte')
    await wrapper.get('#profile-years').setValue('7')
    const [summary, ai, interests] = wrapper.findAllComponents(RichTextField)
    summary!.vm.$emit('update:modelValue', 'Une synthèse.')
    ai!.vm.$emit('update:modelValue', 'Revue de code assistée.')
    interests!.vm.$emit('update:modelValue', 'Le vélo.')
    await save(wrapper)

    expect(vi.mocked(cvApi.saveMasterCv).mock.lastCall![1]).toMatchObject({
      job_title: 'Architecte',
      ai_expertise: 'Revue de code assistée.',
      years_of_experience: 7,
      summary: 'Une synthèse.',
      interests: 'Le vélo.',
    })
    expect(cvApi.saveCity).not.toHaveBeenCalled()
    expect(useToast().current.value?.text).toBe('CV enregistré')
  })

  it('choisit les secteurs dans le référentiel, les nouveaux à la suite', async () => {
    const wrapper = await mountPage()

    await wrapper.get('input[type="checkbox"][value="Banque"]').setValue(true)
    await save(wrapper)

    expect(vi.mocked(cvApi.saveMasterCv).mock.lastCall![1].sectors).toEqual(['Santé', 'Banque'])
  })

  it('enregistre la ville à part, sans toucher au CV', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#profile-city').setValue('Nantes')
    expect(wrapper.text()).toContain('Modifications non enregistrées')
    await save(wrapper)

    expect(cvApi.saveCity).toHaveBeenCalledWith('c1', 'Nantes')
    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
    expect(value(wrapper, '#profile-city')).toBe('Nantes')
    expect(wrapper.text()).not.toContain('Modifications non enregistrées')
  })

  it('garde ce qui est tapé dans la ville pendant son enregistrement', async () => {
    let answer = (_saved: { city: string }) => {}
    vi.mocked(cvApi.saveCity).mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const wrapper = await mountPage()

    await wrapper.get('#profile-city').setValue('Nantes')
    await save(wrapper)
    await wrapper.get('#profile-city').setValue('Angers')
    answer({ city: 'Nantes' })
    await flushPromises()

    expect(value(wrapper, '#profile-city')).toBe('Angers')
    expect(wrapper.text()).toContain('Modifications non enregistrées')
  })
})
