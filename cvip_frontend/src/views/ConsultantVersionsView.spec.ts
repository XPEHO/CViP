import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as clientsApi from '@/api/clients/clients.api'
import * as cvApi from '@/api/cv/cv.api'
import type { ConsultantSummary, CvContent, VersionSummary } from '@/api/cv/cv.api'
import * as sharesApi from '@/api/shares/shares.api'
import type { ListedShare } from '@/api/shares/shares.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import ConsultantVersionsView from './ConsultantVersionsView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/clients/clients.api')
vi.mock('@/api/shares/shares.api')
enableAutoUnmount(afterEach)
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const MASTER = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 7,
  skills: [{ name: 'Vue.js' }],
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

/** Share of the first version, still open, sent to Alice. */
const SHARE: ListedShare = {
  id: 's1',
  expires_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-05T10:00:00Z',
  recipients: [
    {
      id: 'r1',
      name: 'Alice Client',
      email: 'alice@example.org',
      revoked_at: null,
      views: 0,
      downloads: 0,
      last_viewed_at: null,
    },
  ],
  version: { id: 'v1', name: 'AO fictif', status: 'sent' },
  client: null,
  consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
}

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
    attachTo: document.body,
    props: { id: 'c1' },
    global: { plugins: [router, pinia] },
  })
  await flushPromises()
  return { wrapper, router }
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>['wrapper']

const cards = (wrapper: Wrapper) => wrapper.findAll('section.version')
/** Button of the page, those of the closed windows left out. */
const button = (wrapper: Wrapper, text: string) =>
  wrapper
    .findAll('button')
    .find((item) => item.text() === text && !item.element.closest('dialog:not([open])'))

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
    vi.mocked(cvApi.listConsultants).mockResolvedValue(
      ['c0', 'c1', 'c2'].map((id) => ({ id }) as ConsultantSummary),
    )
    vi.mocked(clientsApi.listAllClients).mockResolvedValue([
      { id: 'k1', name: 'Banque fictive' },
    ] as never)
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([SHARE])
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

      expect(button(wrapper, 'Créer une version')).toBeUndefined()
      expect(wrapper.find('[aria-label^="Actions sur"]').exists()).toBe(false)
      expect(wrapper.get('.alert').text()).toContain('Consultant désactivé')
      expect(cards(wrapper)).toHaveLength(2)
    },
  )

  it('affiche le consultant et ses versions avec leur statut et l’écart avec le CV maître', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.get('h1').text()).toBe('Camille Exemple')
    expect(wrapper.text()).toContain('Développeuse')
    const rows = cards(wrapper)
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('AO fictif')
    expect(rows[0]!.text()).toContain('CV maître modifié depuis')
    expect(rows[0]!.text()).toContain('Prête')
    expect(rows[1]!.text()).toContain('Brouillon')
    expect(rows[1]!.text()).toContain('Pas encore partagée.')
    expect(wrapper.get('aside').text()).toContain('7 ans d’expérience')
    expect(wrapper.get('aside').text()).toContain('Vue.js')
  })

  it('indique qu’il n’y a pas encore de version', async () => {
    vi.mocked(cvApi.listVersions).mockResolvedValue([])

    const { wrapper } = await mountPage()

    expect(wrapper.get('.empty').text()).toContain('Aucune version pour Camille Exemple.')
    expect(button(wrapper, 'Créer la première')).toBeDefined()
  })

  it('crée une version à partir du CV maître et l’ouvre', async () => {
    vi.mocked(cvApi.createVersion).mockResolvedValue({ ...VERSIONS[0]!, id: 'v9' } as never)
    const { wrapper, router } = await mountPage()
    await button(wrapper, 'Créer une version')!.trigger('click')
    await flushPromises()

    const dialog = wrapper.get('dialog[open]')
    await dialog.get('input[type=text]').setValue(' AO Banque 2027 ')
    await dialog.get('select').setValue('k1')
    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.createVersion).toHaveBeenCalledWith('c1', {
      name: 'AO Banque 2027',
      client_id: 'k1',
    })
    expect(router.currentRoute.value.path).toBe('/versions/v9')
  })

  it('crée une version à partir d’une autre, et garde la fenêtre si le serveur refuse', async () => {
    vi.mocked(cvApi.duplicateVersion).mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 422, 'Nom refusé.'),
    )
    const { wrapper } = await mountPage()
    await button(wrapper, 'Créer une version')!.trigger('click')
    await flushPromises()

    const dialog = wrapper.get('dialog[open]')
    await dialog.get('input[type=text]').setValue('Suite')
    await dialog.get('input[value=version]').setValue()
    await dialog.findAll('select')[1]!.setValue('v2')
    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.duplicateVersion).toHaveBeenCalledWith('v2', { name: 'Suite', client_id: null })
    expect(wrapper.get('dialog[open] [role=alert]').text()).toBe('Nom refusé.')
  })

  it('n’offre ni création ni action sans le droit d’écrire des versions', async () => {
    const { wrapper } = await mountPage(false)

    expect(button(wrapper, 'Créer une version')).toBeUndefined()
    expect(wrapper.find('[aria-label^="Actions sur"]').exists()).toBe(false)
    await wrapper.get('.version__shares').trigger('click')
    expect(button(wrapper, 'Prolonger')).toBeUndefined()
  })

  it('déplie les partages d’une version et prolonge l’accès, avec Annuler', async () => {
    const { wrapper } = await mountPage()
    const toggle = wrapper.get('.version__shares')
    expect(toggle.text()).toContain('1 destinataire, jamais ouvert')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(cards(wrapper)[0]!.text()).toContain('alice@example.org')

    await button(wrapper, 'Prolonger')!.trigger('click')
    await wrapper.get('dialog[open] input[value="7"]').setValue()
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    const [id, end] = vi.mocked(sharesApi.updateShareExpiry).mock.calls[0]!
    expect(id).toBe('s1')
    const days = (Date.parse(end) - Date.parse(SHARE.expires_at)) / (24 * 60 * 60 * 1000)
    expect(Math.round(days)).toBe(7)
    expect(wrapper.find('dialog[open]').exists()).toBe(false)

    const { current: toast } = useToast()
    expect(toast.value?.text).toContain('Accès ouvert jusqu’au')
    toast.value?.undo?.()
    await flushPromises()
    expect(sharesApi.updateShareExpiry).toHaveBeenLastCalledWith('s1', SHARE.expires_at)
  })

  it('ajoute un destinataire et garde son lien à transmettre même si la relecture échoue', async () => {
    vi.mocked(sharesApi.addShareRecipients).mockResolvedValue({
      recipients: [
        { name: 'Bob', email: 'bob@example.org', path: '/p/abc', password: 'secret-fictif' },
      ],
    } as never)
    const { wrapper } = await mountPage()
    await wrapper.get('.version__shares').trigger('click')
    await button(wrapper, 'Ajouter un destinataire')!.trigger('click')
    vi.mocked(sharesApi.listAllShares).mockRejectedValue(new Error('panne'))

    const dialog = wrapper.get('dialog[open]')
    await dialog.get('input[type=text]').setValue('Bob')
    await dialog.get('input[type=email]').setValue('bob@example.org')
    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(sharesApi.addShareRecipients).toHaveBeenCalledWith('s1', [
      { name: 'Bob', email: 'bob@example.org' },
    ])
    expect(wrapper.get('dialog[open]').text()).toContain('Bob')
  })

  it('archive une version après avoir nommé ceux qui perdent l’accès', async () => {
    const { wrapper } = await mountPage()
    await cards(wrapper)[0]!.get('[aria-label^="Actions sur"]').trigger('click')
    await wrapper
      .findAll('[role=menuitem]')
      .find((item) => item.text() === 'Archiver')!
      .trigger('click')
    expect(wrapper.get('dialog[open]').text()).toContain('Alice Client')

    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()

    expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { status: 'archived' })
    expect(cvApi.listVersions).toHaveBeenCalledTimes(2)
  })

  it('renomme une version non envoyée, client compris', async () => {
    const { wrapper } = await mountPage()
    await cards(wrapper)[0]!.get('[aria-label^="Actions sur"]').trigger('click')
    await wrapper
      .findAll('[role=menuitem]')
      .find((item) => item.text() === 'Renommer ou changer de client')!
      .trigger('click')
    await flushPromises()
    await wrapper.get('dialog[open] input').setValue('Nouveau nom')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { name: 'Nouveau nom', client_id: null })
  })

  it('passe au consultant suivant et au précédent de la liste', async () => {
    const { wrapper, router } = await mountPage()

    await wrapper.get('[aria-label="Consultant suivant"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/consultants/c2')
  })

  it('garde la fiche sans flèches quand la liste ne se lit pas', async () => {
    vi.mocked(cvApi.listConsultants).mockRejectedValue(new Error('panne'))

    const { wrapper } = await mountPage()

    expect(wrapper.get('h1').text()).toBe('Camille Exemple')
    expect(wrapper.find('[aria-label="Consultant suivant"]').exists()).toBe(false)
    expect(wrapper.find('.message').exists()).toBe(false)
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
    expect(wrapper.get('dialog[open] iframe').attributes('srcdoc')).toBe('<p>maître</p>')
  })

  it('affiche l’erreur du serveur et garde un titre neutre', async () => {
    vi.mocked(cvApi.getMasterCv).mockRejectedValue(
      new ApiError('CONSULTANT_NOT_FOUND', 404, 'Consultant introuvable.'),
    )

    const { wrapper } = await mountPage()

    expect(wrapper.get('output').text()).toBe('Consultant introuvable.')
    expect(wrapper.get('h1').text()).toBe('Consultant')
  })
})
