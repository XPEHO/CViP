/* eslint-disable vue/one-component-per-file -- the tests host their own pages. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { Router } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent, MasterCv } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { useCvDraft } from '@/composables/useCvDraft'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import CvPage from './CvPage.vue'

vi.mock('@/api/cv/cv.api')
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
  sectors: [],
  interests: '',
}

/** Master CV as the server sends it. */
const stored = (content: Partial<CvContent> = {}): MasterCv => ({
  content: { ...structuredClone(CONTENT), ...content },
  updated_at: '2027-01-05T10:00:00.000Z',
  confirmed_at: null,
})

/** Whether the pages of the tests save each gesture at once. */
let immediate = false

/** Page with one required field, the title of the CV. */
const Page = defineComponent({
  setup() {
    const cv = useCvDraft()
    return () =>
      h(
        CvPage,
        { title: 'Profil', subtitle: 'Sous-titre', cv, immediate },
        {
          default: ({ content }: { content: CvContent }) =>
            h('input', {
              id: 'title',
              required: true,
              value: content.job_title,
              onInput: (event: Event) =>
                cv.edit({ ...content, job_title: (event.target as HTMLInputElement).value }),
            }),
        },
      )
  },
})

let router: Router

/** Mounts the page, inside a router so that leaving it can be tested. */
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
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Page },
      { path: '/ailleurs', component: { render: () => h('p', 'Ailleurs') } },
    ],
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

/** Button showing exactly this text. */
const button = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((b) => b.text() === text)!

/** Value of the field of the page. */
const title = (wrapper: Wrapper) => (wrapper.get('#title').element as HTMLInputElement).value

/** Presses a key with Ctrl on the page. */
async function press(key: string) {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }))
  await flushPromises()
}

enableAutoUnmount(afterEach)

describe('CvPage', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    immediate = false
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(stored())
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) =>
      stored(JSON.parse(JSON.stringify(content)) as CvContent),
    )
  })

  it('n’active « Enregistrer » qu’avec une modification, et le dit une fois fait', async () => {
    const wrapper = await mountPage()
    expect(button(wrapper, 'Enregistrer').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Enregistré')

    await wrapper.get('#title').setValue('Architecte')
    expect(wrapper.text()).toContain('Modifications non enregistrées')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.saveMasterCv).toHaveBeenCalledOnce()
    expect(useToast().current.value?.text).toBe('CV enregistré')
    expect(wrapper.text()).not.toContain('Modifications non enregistrées')
  })

  it('n’envoie rien tant qu’un champ obligatoire est vide', async () => {
    const wrapper = await mountPage()
    await wrapper.get('#title').setValue('')

    await press('s')

    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
  })

  it('« Annuler » demande confirmation puis rend le dernier enregistrement', async () => {
    const wrapper = await mountPage()
    await wrapper.get('#title').setValue('Architecte')

    await button(wrapper, 'Annuler').trigger('click')
    expect(wrapper.text()).toContain('Annuler vos modifications ?')
    await button(wrapper, 'Annuler mes modifications').trigger('click')

    expect(title(wrapper)).toBe('Développeuse')
  })

  it('annule et rétablit au clavier hors des champs, et enregistre avec Ctrl+S', async () => {
    const wrapper = await mountPage()
    await wrapper.get('#title').setValue('Architecte')

    await press('z')
    expect(title(wrapper)).toBe('Développeuse')
    await press('y')
    expect(title(wrapper)).toBe('Architecte')
    await press('s')

    expect(cvApi.saveMasterCv).toHaveBeenCalledOnce()
  })

  it('propose de recharger un CV modifié ailleurs, et dit ce qui l’a été des deux côtés', async () => {
    vi.mocked(cvApi.saveMasterCv).mockRejectedValueOnce(
      new ApiError('CV_CONFLICT', 409, 'Ce CV a été modifié.'),
    )
    const wrapper = await mountPage()
    await wrapper.get('#title').setValue('Architecte')
    await press('s')
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Le CV a été modifié ailleurs. Rechargez pour voir la dernière version.',
    )
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(stored({ job_title: 'Testeuse' }))

    await button(wrapper, 'Recharger').trigger('click')
    await flushPromises()

    expect(title(wrapper)).toBe('Architecte')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Modifié aussi ailleurs : Titre du CV.')
  })

  it('demande quoi faire avant de quitter avec une saisie non enregistrée', async () => {
    const wrapper = await mountPage()
    await wrapper.get('#title').setValue('Architecte')

    const navigation = router.push('/ailleurs')
    await flushPromises()
    expect(wrapper.text()).toContain('Quitter sans enregistrer ?')
    await button(wrapper, 'Enregistrer et quitter').trigger('click')
    await navigation

    expect(cvApi.saveMasterCv).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.path).toBe('/ailleurs')
  })

  it('sans « Enregistrer » quand chaque geste est enregistré tout de suite', async () => {
    immediate = true
    const wrapper = await mountPage()

    expect(button(wrapper, 'Enregistrer')).toBeUndefined()
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
