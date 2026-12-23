import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent, VersionSummary } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import ConsultantVersionsView from './ConsultantVersionsView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const MASTER = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
} as CvContent

const VERSIONS: VersionSummary[] = [
  {
    id: 'v1',
    consultant_id: 'c1',
    client: null,
    name: 'AO fictif',
    status: 'ready',
    outdated: true,
    updated_at: '2027-01-05T10:00:00Z',
  },
  {
    id: 'v2',
    consultant_id: 'c1',
    client: null,
    name: 'Autre AO',
    status: 'draft',
    updated_at: '2027-01-06T10:00:00Z',
  },
]

/** Mounts the page for a user who may or may not write versions. */
async function mountPage(canWrite = true) {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/consultants', name: RouteName.Consultants, component: stub },
      {
        path: '/consultants/:id',
        name: RouteName.ConsultantVersions,
        component: ConsultantVersionsView,
        props: true,
      },
      { path: '/versions/:id', name: RouteName.Version, component: stub },
    ],
  })
  await router.push('/consultants/c1')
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
  const wrapper = mount(ConsultantVersionsView, {
    props: { id: 'c1' },
    global: { plugins: [router, pinia] },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('ConsultantVersionsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: MASTER,
      updated_at: '2027-01-01T00:00:00Z',
      confirmed_at: null,
      consultant_active: true,
    })
    vi.mocked(cvApi.listVersions).mockResolvedValue(VERSIONS)
  })

  it.each([true, false])(
    'un consultant désactivé est signalé et ne reçoit plus de version (droit d’écrire : %s)',
    async (canWrite) => {
      vi.mocked(cvApi.getMasterCv).mockResolvedValue({
        content: MASTER,
        updated_at: '2027-01-01T00:00:00Z',
        confirmed_at: null,
        consultant_active: false,
      })

      const { wrapper } = await mountPage(canWrite)

      expect(wrapper.find('form').exists()).toBe(false)
      expect(wrapper.get('.alert').text()).toContain('Consultant désactivé')
      expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    },
  )

  it('affiche le consultant et ses versions avec leur statut et l’écart avec le CV maître', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.get('h1').text()).toBe('Camille Exemple')
    expect(wrapper.text()).toContain('Développeuse')
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('AO fictif')
    expect(rows[0]!.text()).toContain('CV maître modifié depuis')
    expect(rows[0]!.text()).toContain('Prête')
    expect(rows[1]!.text()).toContain('Brouillon')
  })

  it('indique qu’il n’y a pas encore de version', async () => {
    vi.mocked(cvApi.listVersions).mockResolvedValue([])

    const { wrapper } = await mountPage()

    expect(wrapper.get('tbody').text()).toBe("Aucune version pour l'instant.")
  })

  it('crée une version à partir du CV maître et l’ouvre', async () => {
    vi.mocked(cvApi.createVersion).mockResolvedValue({ ...VERSIONS[0]!, id: 'v9' } as never)
    const { wrapper, router } = await mountPage()

    await wrapper.get('#version-name').setValue('AO Banque 2027')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.createVersion).toHaveBeenCalledWith('c1', { name: 'AO Banque 2027' })
    expect(router.currentRoute.value.name).toBe(RouteName.Version)
    expect(router.currentRoute.value.params.id).toBe('v9')
  })

  it('n’offre pas la création sans le droit d’écrire des versions', async () => {
    const { wrapper } = await mountPage(false)

    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('affiche le rendu du CV maître en grand, en un clic', async () => {
    vi.mocked(cvApi.previewMasterCv).mockResolvedValue('<p>maître</p>')
    const { wrapper } = await mountPage()

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Voir le CV maître')!
      .trigger('click')
    await flushPromises()

    expect(cvApi.previewMasterCv).toHaveBeenCalledWith('c1')
    expect(wrapper.get('dialog').attributes('open')).toBeDefined()
    expect(wrapper.get('dialog iframe').attributes('srcdoc')).toBe('<p>maître</p>')
  })

  it('affiche l’erreur du serveur et garde un titre neutre', async () => {
    vi.mocked(cvApi.getMasterCv).mockRejectedValue(
      new ApiError('CONSULTANT_NOT_FOUND', 404, 'Consultant introuvable.'),
    )

    const { wrapper } = await mountPage()

    expect(wrapper.get('output').text()).toBe('Consultant introuvable.')
    expect(wrapper.get('h1').text()).toBe('Versions de CV')
  })
})
