import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as clientsApi from '@/api/clients/clients.api'
import * as cvApi from '@/api/cv/cv.api'
import type { ConsultantSummary, VersionSummary } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ConsultantsView from './ConsultantsView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/clients/clients.api')
enableAutoUnmount(afterEach)

const TWO_YEARS_AGO = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000).toISOString()

/** Consultant of the list with these values. */
const consultant = (values: Partial<ConsultantSummary>): ConsultantSummary => ({
  id: 'c1',
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 7,
  cv_updated_at: new Date().toISOString(),
  cv_confirmed_at: null,
  skills: ['Vue.js', 'TypeScript', 'PostgreSQL', 'Docker', 'Écoconception'],
  ...values,
})
const CONSULTANTS = [
  consultant({}),
  consultant({
    id: 'c2',
    first_name: 'Sam',
    last_name: 'Fictif',
    job_title: null,
    years_of_experience: null,
    cv_updated_at: TWO_YEARS_AGO,
    skills: [],
  }),
]
const VERSIONS = ['v1', 'v2', 'v3'].map(
  (id) => ({ id, name: `Version ${id}`, client: null, status: 'draft' }) as VersionSummary,
)

/** Mounts the list in the page, for a user who may or may not write versions. */
async function mountPage(canWrite = true) {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/consultants', name: RouteName.Consultants, component: ConsultantsView },
      { path: '/consultants/:id', name: RouteName.ConsultantVersions, component: stub },
      { path: '/versions/:id', name: RouteName.Version, component: stub },
    ],
  })
  await router.push('/consultants')
  await router.isReady()
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'sam@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities: canWrite ? ['readAllCvs', 'writeVersions'] : ['readAllCvs'],
  }
  const wrapper = mount(ConsultantsView, {
    attachTo: document.body,
    global: { plugins: [router, pinia] },
  })
  await flushPromises()
  return { wrapper, router }
}
type Wrapper = Awaited<ReturnType<typeof mountPage>>['wrapper']

const rows = (wrapper: Wrapper) => wrapper.findAll('.people__list > li')
const rowButton = (wrapper: Wrapper, id: string) => wrapper.get(`[data-consultant="${id}"]`)
const press = async (key: string, target: EventTarget = document.body) => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  await flushPromises()
}

describe('ConsultantsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    // jsdom does not scroll.
    Element.prototype.scrollIntoView = vi.fn<() => void>()
    vi.mocked(cvApi.listConsultants).mockResolvedValue(CONSULTANTS)
    vi.mocked(cvApi.listVersions).mockResolvedValue(VERSIONS)
    vi.mocked(clientsApi.listAllClients).mockResolvedValue([])
  })

  it('liste les consultants, leur métier, quatre compétences et le CV à mettre à jour', async () => {
    const { wrapper } = await mountPage()

    const [first, second] = rows(wrapper)
    expect(wrapper.get('.page-header').text()).toContain('2 sur 2')
    expect(first!.text()).toContain('Développeuse')
    expect(first!.findAll('.skills li').map((li) => li.text())).toHaveLength(5)
    expect(first!.text()).toContain('+')
    expect(first!.text()).not.toContain('CV à mettre à jour')
    expect(second!.text()).toContain('CV à mettre à jour')
  })

  it.each([
    ['  VUE ', 'Camille Exemple'],
    ['ecoconception', 'Camille Exemple'],
    ['développeuse', 'Camille Exemple'],
    ['fictif', 'Sam Fictif'],
  ])('cherche « %s » pendant la saisie, sans accent ni casse', async (text, found) => {
    const { wrapper } = await mountPage()

    await wrapper.get('input[type=search]').setValue(text)

    expect(rows(wrapper)).toHaveLength(1)
    expect(rows(wrapper)[0]!.text()).toContain(found)
    expect(wrapper.get('.page-header').text()).toContain('1 sur 2')
  })

  it('met en avant la compétence cherchée, même loin dans le CV', async () => {
    const { wrapper } = await mountPage()

    await wrapper.get('input[type=search]').setValue('ecoconception')

    expect(wrapper.get('.badge--primary').text()).toBe('Écoconception')
  })

  it('montre la ville de chacun et filtre par ville', async () => {
    vi.mocked(cvApi.listConsultants).mockResolvedValue([
      consultant({ city: 'Lille' }),
      consultant({ id: 'c2', last_name: 'Fictif', city: 'Nantes' }),
    ])
    const { wrapper } = await mountPage()

    expect(wrapper.findAll('.row .entry-detail')[0]!.text()).toBe('Développeuse · Lille')
    const select = wrapper.get('select')
    expect(select.findAll('option').map((option) => option.text())).toEqual([
      'Toutes les villes',
      'Lille',
      'Nantes',
    ])
    await select.setValue('Nantes')

    expect(wrapper.findAll('.row')).toHaveLength(1)
    expect(wrapper.get('.row').text()).toContain('Fictif')
  })

  it('ne garde que les CV à mettre à jour, puis dit quand personne ne correspond', async () => {
    const { wrapper } = await mountPage()

    await wrapper.get('input[type=checkbox]').setValue(true)
    expect(rows(wrapper)).toHaveLength(1)
    expect(rows(wrapper)[0]!.text()).toContain('Sam Fictif')

    await wrapper.get('input[type=search]').setValue('camille')
    expect(wrapper.text()).toContain('Aucun consultant ne correspond. Élargissez la recherche.')
  })

  it('ne signale plus un CV ancien que son consultant a confirmé à jour', async () => {
    vi.mocked(cvApi.listConsultants).mockResolvedValue([
      consultant({ cv_updated_at: TWO_YEARS_AGO, cv_confirmed_at: new Date().toISOString() }),
    ])

    const { wrapper } = await mountPage()

    expect(wrapper.text()).not.toContain('CV à mettre à jour,')
    expect(rows(wrapper)[0]!.find('.badge--warning').exists()).toBe(false)
  })

  it('montre l’aperçu d’un consultant avec ses deux dernières versions', async () => {
    const { wrapper } = await mountPage()

    await rowButton(wrapper, 'c1').trigger('click')
    await flushPromises()

    const peek = wrapper.get('aside')
    expect(rowButton(wrapper, 'c1').attributes('aria-expanded')).toBe('true')
    expect(peek.text()).toContain('7 ans d’expérience')
    expect(peek.text()).toContain('Mis à jour aujourd’hui')
    expect(peek.findAll('a[href^="/versions/"]').map((a) => a.text())).toEqual([
      'Version v1',
      'Version v2',
    ])
    expect(peek.get('a[href="/consultants/c1"]').text()).toBe('Ouvrir la fiche')
  })

  it('passe d’un consultant à l’autre au clavier, puis ferme avec Échap et rend le focus', async () => {
    const { wrapper } = await mountPage()
    const first = rowButton(wrapper, 'c1').element as HTMLElement
    first.focus()
    await rowButton(wrapper, 'c1').trigger('click')

    await press('ArrowDown', first)
    expect(wrapper.get('aside h2').text()).toBe('Sam Fictif')
    expect(document.activeElement).toBe(rowButton(wrapper, 'c2').element)
    await press('ArrowDown')
    expect(wrapper.get('aside h2').text()).toBe('Camille Exemple')

    // In a field, the arrows and Escape belong to the field.
    await press('ArrowDown', wrapper.get('input[type=search]').element)
    expect(wrapper.get('aside h2').text()).toBe('Camille Exemple')

    await press('Escape')
    expect(wrapper.find('aside').exists()).toBe(false)
    expect(document.activeElement).toBe(rowButton(wrapper, 'c1').element)
  })

  it('oublie les versions arrivées après le choix d’un autre consultant', async () => {
    let answer: (list: VersionSummary[]) => void = () => undefined
    vi.mocked(cvApi.listVersions).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    vi.mocked(cvApi.listVersions).mockResolvedValue([])
    const { wrapper } = await mountPage()

    await rowButton(wrapper, 'c1').trigger('click')
    await rowButton(wrapper, 'c2').trigger('click')
    answer(VERSIONS)
    await flushPromises()

    expect(wrapper.get('aside').text()).not.toContain('Version v1')
  })

  it('crée une version depuis l’aperçu et l’ouvre', async () => {
    vi.mocked(cvApi.createVersion).mockResolvedValue({ id: 'v9' } as never)
    const { wrapper, router } = await mountPage()
    await rowButton(wrapper, 'c1').trigger('click')
    await wrapper.get('aside .btn--primary').trigger('click')
    await flushPromises()

    const dialog = wrapper.get('dialog[open]')
    expect(dialog.text()).toContain('Créer une version pour Camille Exemple')
    await dialog.get('input[type=text]').setValue('AO fictif')
    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.createVersion).toHaveBeenCalledWith('c1', { name: 'AO fictif', client_id: null })
    expect(router.currentRoute.value.path).toBe('/versions/v9')
  })

  it('n’offre pas la création sans le droit d’écrire des versions', async () => {
    const { wrapper } = await mountPage(false)

    await rowButton(wrapper, 'c1').trigger('click')

    expect(wrapper.get('aside').text()).not.toContain('Créer une version')
  })

  it('affiche l’erreur du serveur', async () => {
    vi.mocked(cvApi.listConsultants).mockRejectedValue(
      new ApiError('FORBIDDEN', 403, 'Action non autorisée pour votre rôle.'),
    )

    const { wrapper } = await mountPage()

    expect(wrapper.get('output').text()).toBe('Action non autorisée pour votre rôle.')
  })
})
