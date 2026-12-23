import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { Router } from 'vue-router'
import { ApiError } from '@/api/core/api-error'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import CvSheet from '@/components/CvSheet.vue'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import * as files from '@/utils/download'
import MyCvView from './MyCvView.vue'

vi.mock('@/api/cv/cv.api', async (original) => ({
  ...(await original<typeof cvApi>()),
  getMasterCv: vi.fn<typeof cvApi.getMasterCv>(),
  confirmMasterCv: vi.fn<typeof cvApi.confirmMasterCv>(),
  previewMasterCv: vi.fn<typeof cvApi.previewMasterCv>(),
  masterCvPdf: vi.fn<typeof cvApi.masterCvPdf>(),
}))
vi.mock('@/utils/download')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Experience of the fictitious CV. */
const experience = (kind: 'mission' | 'previous', company: string) => ({
  kind,
  company,
  title: 'Développeuse',
  start_date: '2020-01-01',
  end_date: '2021-01-01',
  description: 'Fait.',
  skills: [],
})

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: 'Une synthèse.',
  ai_expertise: '',
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [experience('previous', 'Ancienne'), experience('mission', 'Cliente')],
  sectors: [],
  interests: '',
}

/** Page another part of the CV leads to. */
const Elsewhere = { render: () => h('p', 'Ailleurs') }

let router: Router

/** Mounts « Mon CV » for a consultant and waits for the CV and its sheet. */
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
      { path: '/mon-cv', name: RouteName.MyCv, component: MyCvView },
      ...[RouteName.MyProfile, RouteName.MyCareer, RouteName.MySkills, RouteName.MyTraining].map(
        (name) => ({ path: `/${name}`, name, component: Elsewhere }),
      ),
    ],
  })
  await router.push('/mon-cv')
  await router.isReady()
  const wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
    attachTo: document.body,
    global: { plugins: [pinia, router], stubs: { CvSheet: true } },
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Button found by its text. */
const button = (wrapper: Wrapper, name: string) =>
  wrapper.findAll('button').find((b) => b.text() === name)

/** Serves the CV as last changed and confirmed at these dates. */
const serve = (updatedAt: string, confirmedAt: string | null = null) =>
  vi.mocked(cvApi.getMasterCv).mockResolvedValue({
    content: structuredClone(CONTENT),
    updated_at: updatedAt,
    confirmed_at: confirmedAt,
  })

enableAutoUnmount(afterEach)

describe('MyCvView', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    serve('2020-01-05T10:00:00Z')
    vi.mocked(cvApi.previewMasterCv).mockResolvedValue('<html><body>CV</body></html>')
    vi.mocked(cvApi.masterCvPdf).mockResolvedValue({
      blob: new Blob(['%PDF']),
      name: 'Exemple-Camille-CV.pdf',
    })
  })

  it('montre le CV, son âge et ce qui reste à compléter', async () => {
    const wrapper = await mountPage()

    expect(wrapper.findComponent(CvSheet).props('html')).toContain('CV')
    expect(wrapper.get('.page-header__subtitle').text()).toContain('Dernière mise à jour il y a')
    expect(wrapper.get('.page-header__subtitle').text()).toContain('comme à mettre à jour')
    const rows = wrapper.findAll('.completion li').map((row) => row.text())
    expect(rows).toEqual([
      'ProfilComplet',
      'ParcoursComplet',
      'CompétencesVide',
      'Formations et languesVide',
      'Expertise IAVide',
    ])
  })

  it('déclare le CV à jour sans l’enregistrer, puis ne le propose plus', async () => {
    vi.mocked(cvApi.confirmMasterCv).mockResolvedValue({ confirmed_at: new Date().toISOString() })
    const wrapper = await mountPage()

    await button(wrapper, 'Mon CV est à jour')!.trigger('click')
    await flushPromises()

    expect(cvApi.confirmMasterCv).toHaveBeenCalledWith('c1', '2020-01-05T10:00:00Z')
    expect(wrapper.get('.page-header__subtitle').text()).toBe('Confirmé à jour aujourd’hui.')
    expect(button(wrapper, 'Mon CV est à jour')).toBeUndefined()
    expect(useToast().current.value?.text).toContain('Merci')
  })

  it('relit et redessine le CV modifié ailleurs au lieu de le déclarer à jour', async () => {
    vi.mocked(cvApi.confirmMasterCv).mockRejectedValue(
      new ApiError('CV_CONFLICT', 409, 'Ce CV a été modifié.'),
    )
    const wrapper = await mountPage()

    serve('2020-02-01T10:00:00Z')
    await button(wrapper, 'Mon CV est à jour')!.trigger('click')
    await flushPromises()

    expect(cvApi.getMasterCv).toHaveBeenCalledTimes(2)
    expect(cvApi.previewMasterCv).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Ce CV a été modifié.')
  })

  it('propose de réessayer quand le CV ne se dessine pas', async () => {
    vi.mocked(cvApi.previewMasterCv).mockRejectedValueOnce(
      new ApiError('NETWORK_ERROR', 0, 'Serveur injoignable.'),
    )
    const wrapper = await mountPage()
    expect(wrapper.get('[role="alert"]').text()).toContain('Réessayer')

    await button(wrapper, 'Réessayer')!.trigger('click')
    await flushPromises()

    expect(cvApi.previewMasterCv).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findComponent(CvSheet).props('html')).toContain('CV')
  })

  it('télécharge le PDF sous le nom donné par le serveur', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Télécharger le PDF')!.trigger('click')
    await flushPromises()

    expect(files.downloadFile).toHaveBeenCalledWith(expect.any(Blob), 'Exemple-Camille-CV.pdf')
  })

  it('mène de chaque partie du CV à la page qui la remplit', async () => {
    const wrapper = await mountPage()

    wrapper.findComponent(CvSheet).vm.$emit('pick', 'heading')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe(RouteName.MyProfile)

    await router.push('/mon-cv')
    await flushPromises()
    // The sheet lists the missions first: its second card is the previous experience.
    wrapper.findComponent(CvSheet).vm.$emit('experience', 1)
    await flushPromises()
    expect(router.currentRoute.value.name).toBe(RouteName.MyCareer)
    expect(router.currentRoute.value.query).toEqual({ experience: '0' })
  })

  it('mène à « Expertise IA », dans le Profil, depuis le CV comme depuis la carte', async () => {
    const wrapper = await mountPage()
    const link = wrapper.findAll('.completion a').find((a) => a.text().startsWith('Expertise IA'))!
    expect(link.attributes('href')).toBe(`/${RouteName.MyProfile}#ai-expertise`)

    wrapper.findComponent(CvSheet).vm.$emit('pick', 'aiExpertise')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe(RouteName.MyProfile)
    expect(router.currentRoute.value.hash).toBe('#ai-expertise')
  })
})
