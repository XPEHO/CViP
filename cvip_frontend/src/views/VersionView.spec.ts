import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getClient, listAllClients } from '@/api/clients/clients.api'
import type { ClientSummary } from '@/api/clients/clients.api'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent, CvVersion, DiffSection } from '@/api/cv/cv.api'
import * as sharesApi from '@/api/shares/shares.api'
import type { Share } from '@/api/shares/shares.api'
import { ApiError } from '@/api/core/api-error'
import RichTextField from '@/components/RichTextField.vue'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import VersionView from './VersionView.vue'

vi.mock('@/api/cv/cv.api', async (original) => ({
  ...(await original<typeof import('@/api/cv/cv.api')>()),
  deleteVersion: vi.fn<typeof cvApi.deleteVersion>(),
  duplicateVersion: vi.fn<typeof cvApi.duplicateVersion>(),
  getVersion: vi.fn<typeof cvApi.getVersion>(),
  getVersionDiff: vi.fn<typeof cvApi.getVersionDiff>(),
  previewVersion: vi.fn<typeof cvApi.previewVersion>(),
  previewVersionDraft: vi.fn<typeof cvApi.previewVersionDraft>(),
  resyncVersion: vi.fn<typeof cvApi.resyncVersion>(),
  updateVersion: vi.fn<typeof cvApi.updateVersion>(),
  versionPdf: vi.fn<typeof cvApi.versionPdf>(),
}))
vi.mock('@/api/shares/shares.api', async (original) => ({
  ...(await original<typeof import('@/api/shares/shares.api')>()),
  addShareRecipients: vi.fn<typeof sharesApi.addShareRecipients>(),
  createShare: vi.fn<typeof sharesApi.createShare>(),
  listShares: vi.fn<typeof sharesApi.listShares>(),
  revokeRecipient: vi.fn<typeof sharesApi.revokeRecipient>(),
  revokeShare: vi.fn<typeof sharesApi.revokeShare>(),
  updateShareExpiry: vi.fn<typeof sharesApi.updateShareExpiry>(),
}))
vi.mock('@/api/clients/clients.api')
vi.mock('@/api/core/http-client', () => ({
  BASE_URL: '/api',
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

enableAutoUnmount(afterEach)

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: 'Profil fictif.',
  ai_expertise: '',
  skills: [
    { name: 'Vue', category: 'Web', level: 4, years: 3 },
    { name: 'Node', category: 'Serveur', level: 3, years: 2 },
  ],
  languages: [],
  education: [],
  certifications: [],
  experiences: [
    {
      kind: 'mission',
      company: 'Client A',
      title: 'Dev',
      start_date: '2020-01-01',
      end_date: null,
      description: 'Texte du maître',
      skills: [],
    },
  ],
  sectors: ['Banque'],
  interests: '',
}

/** Fictitious version. */
function version(values: Partial<CvVersion> = {}): CvVersion {
  return {
    id: 'v1',
    consultant_id: 'c1',
    client: { id: 'cl1', name: 'Banque Gamma' },
    name: 'AO fictif',
    status: 'draft',
    outdated: false,
    updated_at: '2027-01-05T10:00:00Z',
    content: structuredClone(CONTENT),
    layout: {
      order: ['summary', 'experience', 'skills'],
      hidden: [],
      featured_categories: ['Web'],
      anonymized: false,
    },
    ...values,
  }
}

const SHARE: Share = {
  id: 's1',
  expires_at: '2999-01-01T00:00:00Z',
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-01T00:00:00Z',
  recipients: [
    {
      id: 'r1',
      name: 'Alex Exemple',
      email: 'alex@example.org',
      revoked_at: null,
      views: 0,
      downloads: 0,
      last_viewed_at: null,
    },
  ],
}

const GAPS: DiffSection[] = [
  {
    section: 'summary',
    entries: [
      {
        id: 'texte',
        kind: 'modified',
        changes: [{ field: 'summary', before: 'Profil fictif.', after: 'Profil **relu**.' }],
      },
    ],
  },
  { section: 'skills', entries: [{ id: 'comp', kind: 'added', name: 'Kafka' }] },
]

/** Mounts the page for a user who may or may not write versions, on a version with these values. */
async function mountPage(
  values: Partial<CvVersion> = {},
  canWrite = true,
  address = '/versions/v1',
) {
  vi.mocked(cvApi.getVersion).mockImplementation(async (id) => version({ id, ...values }))
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/consultants', name: RouteName.Consultants, component: stub },
      { path: '/consultants/:id', name: RouteName.ConsultantVersions, component: stub },
      { path: '/versions/:id', name: RouteName.Version, component: VersionView, props: true },
    ],
  })
  await router.push(address)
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
  // Through the router: the guard of the unsaved changes only runs on a routed view.
  const wrapper = mount(
    // One instance per version, as the application shows them.
    {
      template:
        '<RouterView v-slot="{ Component, route }"><component :is="Component" :key="route.params.id" /></RouterView>',
    },
    {
      global: { plugins: [router, pinia] },
      attachTo: document.body,
    },
  )
  await flushPromises()
  // The panel is loaded apart.
  await vi.dynamicImportSettled()
  await flushPromises()
  return { wrapper, router }
}

/** Button with this text or accessible name, out of the windows unless one is given. */
function button(wrapper: Pick<VueWrapper, 'findAll'>, name: string) {
  const found = wrapper
    .findAll('button')
    .find((b) => b.text() === name || b.attributes('aria-label') === name)
  if (!found) throw new Error(`Pas de bouton « ${name} »`)
  return found
}

/** Window with this title, which must be open. */
function openDialog(wrapper: VueWrapper, title: string) {
  const dialog = wrapper.findAll('dialog[open]').find((d) => d.get('h2').text() === title)
  if (!dialog) throw new Error(`Pas de fenêtre « ${title} » ouverte`)
  return dialog
}

/** Runs an action of the « Autres actions » menu. */
async function choose(wrapper: VueWrapper, label: string) {
  await button(wrapper, 'Autres actions').trigger('click')
  await wrapper
    .findAll('[role=menuitem]')
    .find((item) => item.text() === label)!
    .trigger('click')
  await flushPromises()
}

/** Labels of the actions of the menu. */
async function menuOf(wrapper: VueWrapper): Promise<string[]> {
  await button(wrapper, 'Autres actions').trigger('click')
  return wrapper.findAll('[role=menuitem]').map((item) => item.text())
}

/** Text of the message at the bottom of the screen. */
const toast = () => useToast().current.value?.text

describe('VersionView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(cvApi.previewVersion).mockResolvedValue('<p>rendu</p>')
    vi.mocked(cvApi.previewVersionDraft).mockResolvedValue('<p>brouillon</p>')
    vi.mocked(sharesApi.listShares).mockResolvedValue([])
    vi.mocked(cvApi.getVersionDiff).mockResolvedValue(GAPS)
    vi.mocked(cvApi.updateVersion).mockImplementation(async (id, values) => {
      const { content, layout, name, status } = { ...version(), ...values }
      return version({ id, content, layout, name, status })
    })
    vi.mocked(getClient).mockResolvedValue({ contacts: [] } as never)
    vi.mocked(listAllClients).mockResolvedValue([
      { id: 'cl2', name: 'Enseigne Alpha' } as ClientSummary,
    ])
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('montre le nom, le client, le statut et le CV de la version', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.get('h1').text()).toBe('AO fictif')
    expect(wrapper.get('header').text()).toContain('Camille Exemple')
    expect(wrapper.get('header').text()).toContain('Brouillon')
    expect(wrapper.get('header').text()).toContain('pour Banque Gamma')
    expect(wrapper.get('iframe').attributes('srcdoc')).toBe('<p>rendu</p>')
    expect(cvApi.getVersionDiff).not.toHaveBeenCalled()
  })

  it('affiche l’erreur du serveur quand la version ne se charge pas', async () => {
    const { wrapper } = await mountPage()
    vi.mocked(cvApi.getVersion).mockRejectedValue(
      new ApiError('VERSION_NOT_FOUND', 404, 'Version introuvable.'),
    )
    wrapper.unmount()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<p />' } }],
    })
    const page = mount(VersionView, {
      props: { id: 'v9' },
      global: { plugins: [router], stubs: { RouterLink: true } },
    })
    await flushPromises()

    expect(page.get('output').text()).toBe('Version introuvable.')
  })

  describe('édition', () => {
    it('ouvre une rubrique à la fois, les compétences d’abord', async () => {
      const { wrapper } = await mountPage()
      const opened = () => wrapper.findAll('h2 button[aria-expanded=true]').map((b) => b.text())
      expect(opened()).toEqual(['Compétences 2 sur 2'])

      await wrapper.get('[data-title=heading]').trigger('click')
      expect(opened()).toEqual(['Titre et synthèse'])
      expect(wrapper.get<HTMLInputElement>('#job-title').element.value).toBe('Développeuse')

      await wrapper.get('[data-title=heading]').trigger('click')
      expect(opened()).toEqual([])
    })

    it('enregistre les textes, les masquages et l’ordre, puis le dit', async () => {
      const { wrapper } = await mountPage()
      expect(button(wrapper, 'Enregistrer').attributes('disabled')).toBeDefined()

      await wrapper.get('input[aria-label="Afficher Compétences"]').setValue(false)
      await wrapper
        .get('button[aria-label="Déplacer Compétences"]')
        .trigger('keydown', { key: 'ArrowUp' })
      await wrapper.get('[data-title=heading]').trigger('click')
      await wrapper.get('#job-title').setValue('Tech lead')
      wrapper.getComponent(RichTextField).vm.$emit('update:modelValue', 'Synthèse **adaptée**')
      await wrapper.get('[data-title=sectors]').trigger('click')
      await wrapper.get('#sectors').setValue('Banque, Santé, ')
      expect(wrapper.get<HTMLInputElement>('#sectors').element.value).toBe('Banque, Santé, ')
      await wrapper.get('[data-title=experience]').trigger('click')
      await button(wrapper, 'Réécrire Client A').trigger('click')
      wrapper.getComponent(RichTextField).vm.$emit('update:modelValue', 'Texte adapté')
      await flushPromises()
      await wrapper.get('input[aria-label="Afficher Client A"]').setValue(false)
      // A hidden experience has no text to rewrite.
      expect(wrapper.find('button[aria-label="Fermer Client A"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('Modifications non enregistrées')

      await button(wrapper, 'Enregistrer').trigger('click')
      await flushPromises()

      const [id, values] = vi.mocked(cvApi.updateVersion).mock.calls[0]!
      expect(id).toBe('v1')
      expect(Object.keys(values).sort()).toEqual(['content', 'layout', 'settled_gaps'])
      expect(values.content).toMatchObject({
        job_title: 'Tech lead',
        summary: 'Synthèse **adaptée**',
        sectors: ['Banque', 'Santé'],
        experiences: [{ hidden: true, description: 'Texte adapté' }],
      })
      expect(values.layout!.hidden).toEqual(['skills'])
      expect(values.layout!.order.slice(0, 3)).toEqual(['summary', 'skills', 'experience'])
      expect(toast()).toBe('Version enregistrée')
      expect(wrapper.text()).toContain('Enregistré')
      expect(button(wrapper, 'Enregistrer').attributes('disabled')).toBeDefined()
    })

    it('masque une compétence et le défait depuis le message', async () => {
      const { wrapper } = await mountPage()

      await button(wrapper, 'Vue, masquer').trigger('click')
      await flushPromises()

      expect(toast()).toBe('Vue masquée dans cette version, Web quitte le haut du CV')
      expect(document.activeElement).toBe(button(wrapper, 'Vue, afficher').element)
      useToast().current.value!.undo!()
      await flushPromises()
      expect(button(wrapper, 'Vue, masquer').exists()).toBe(true)
      expect(wrapper.text()).toContain('Enregistré')
    })

    it('retire le message d’une action annulée par la barre : il en annulerait une autre', async () => {
      const { wrapper } = await mountPage()
      await button(wrapper, 'Vue, masquer').trigger('click')
      await flushPromises()
      expect(toast()).toContain('Vue masquée')

      await button(wrapper, 'Annuler la dernière action').trigger('click')
      expect(toast()).toBeUndefined()
    })

    it('ignore les raccourcis derrière la question posée en quittant', async () => {
      const { wrapper, router } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      void router.push('/consultants')
      await flushPromises()
      expect(wrapper.find('dialog[open]').exists()).toBe(true)

      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
      )
      await flushPromises()
      expect(wrapper.text()).toContain('Modifications non enregistrées')
      expect(
        wrapper.get<HTMLInputElement>('input[aria-label="Afficher Secteurs"]').element.checked,
      ).toBe(false)
    })

    it('annule et rétablit par les boutons et au clavier, sauf dans un champ', async () => {
      const { wrapper } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Compétences"]').setValue(false)
      const shown = () =>
        wrapper.get<HTMLInputElement>('input[aria-label="Afficher Compétences"]').element.checked
      const press = async (key: string, target: Element = document.body) => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }))
        await flushPromises()
      }

      await button(wrapper, 'Annuler la dernière action').trigger('click')
      expect(shown()).toBe(true)
      await button(wrapper, 'Rétablir').trigger('click')
      expect(shown()).toBe(false)
      await press('z')
      expect(shown()).toBe(true)
      await press('y')
      expect(shown()).toBe(false)

      await wrapper.get('[data-title=heading]').trigger('click')
      await press('z', wrapper.get('#job-title').element)
      expect(shown()).toBe(false)
      await press('s', wrapper.get('#job-title').element)
      expect(cvApi.updateVersion).toHaveBeenCalledTimes(1)
    })

    it('rend le CV avec les modifications, une fois la saisie en pause', async () => {
      const { wrapper } = await mountPage()
      vi.useFakeTimers()

      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      await wrapper.get('input[aria-label="Afficher Expertise IA"]').setValue(false)
      expect(cvApi.previewVersionDraft).not.toHaveBeenCalled()
      await vi.runAllTimersAsync()

      expect(cvApi.previewVersionDraft).toHaveBeenCalledOnce()
      const [, sent] = vi.mocked(cvApi.previewVersionDraft).mock.calls[0]!
      expect(sent.layout.hidden).toEqual(['sectors', 'aiExpertise'])
    })

    it('prévient quand l’aperçu n’a pas pu suivre', async () => {
      vi.mocked(cvApi.previewVersionDraft).mockRejectedValue(new Error('réseau'))
      const { wrapper } = await mountPage()
      vi.useFakeTimers()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      await vi.runAllTimersAsync()

      expect(wrapper.text()).toContain('Le CV affiché n’est pas à jour')
    })

    it('demande avant de quitter avec des modifications', async () => {
      const { wrapper, router } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)

      const leaving = router.push('/consultants')
      await flushPromises()
      const dialog = openDialog(wrapper, 'Quitter sans enregistrer ?')
      await button(dialog, 'Enregistrer et quitter').trigger('click')
      await leaving

      expect(cvApi.updateVersion).toHaveBeenCalledOnce()
      expect(router.currentRoute.value.path).toBe('/consultants')
    })

    it('demande aussi avant de passer à une autre version, puis n’en garde rien', async () => {
      const { wrapper, router } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)

      const leaving = router.push('/versions/v2')
      await flushPromises()
      const dialog = openDialog(wrapper, 'Quitter sans enregistrer ?')
      await button(dialog, 'Ne pas enregistrer').trigger('click')
      await leaving
      await flushPromises()

      expect(cvApi.updateVersion).not.toHaveBeenCalled()
      expect(cvApi.getVersion).toHaveBeenLastCalledWith('v2')
      expect(wrapper.text()).not.toContain('Modifications non enregistrées')
      expect(cvApi.previewVersion).toHaveBeenCalledTimes(2)
    })

    it('garde ce qui est saisi quand l’enregistrement échoue', async () => {
      vi.mocked(cvApi.updateVersion).mockRejectedValue(
        new ApiError('VERSION_LOCKED', 409, 'Version figée.'),
      )
      const { wrapper } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      await button(wrapper, 'Enregistrer').trigger('click')
      await flushPromises()

      expect(wrapper.get('.message--error').text()).not.toBe('')
      expect(wrapper.text()).toContain('Modifications non enregistrées')
    })
  })

  describe('écarts avec le CV maître', () => {
    it('retire de l’adresse une demande d’écarts quand il n’en reste pas', async () => {
      const { router } = await mountPage({ outdated: false }, true, '/versions/v1?faire=ecarts')

      expect(router.currentRoute.value.fullPath).toBe('/versions/v1')
    })

    /** Page with two differences, their window open. */
    async function openGaps() {
      const page = await mountPage({ outdated: true })
      expect(page.wrapper.get('.notice').text()).toContain('2 écarts avec cette version')
      await button(page.wrapper, 'Voir les écarts').trigger('click')
      return { ...page, dialog: openDialog(page.wrapper, 'Écarts avec le CV maître') }
    }

    it('montre les deux côtés de chaque écart, mis en forme', async () => {
      const { dialog } = await openGaps()

      expect(dialog.text()).toContain('Dans cette version')
      expect(dialog.findAll('strong').map((s) => s.text())).toContain('relu')
      expect(dialog.text()).toContain('Compétence ajoutée')
      expect(dialog.text()).toContain('Kafka')
    })

    it('reprend un écart, garde l’autre, puis déclare les deux tranchés', async () => {
      vi.mocked(cvApi.resyncVersion).mockResolvedValue({
        content: { ...structuredClone(CONTENT), summary: 'Profil **relu**.' },
        layout: { ...version().layout, featured_categories: [] },
        removed_featured_categories: ['Web'],
      })
      const { wrapper, dialog } = await openGaps()

      await button(dialog, 'Reprendre, Synthèse modifiée').trigger('click')
      await flushPromises()
      expect(vi.mocked(cvApi.resyncVersion).mock.calls[0]![1]).toMatchObject({
        take: ['texte'],
        content: { summary: 'Profil fictif.' },
      })
      expect(dialog.get('output').text()).toBe('Écart repris, Web hors du haut du CV')
      expect(dialog.findAll('.gap')).toHaveLength(1)

      await button(dialog, 'Garder ma version, Compétence ajoutée, Kafka').trigger('click')
      await flushPromises()
      expect(wrapper.find('dialog[open]').exists()).toBe(false)
      expect(toast()).toBe('Cette version est à jour')
      expect(wrapper.find('.notice').exists()).toBe(false)

      await button(wrapper, 'Enregistrer').trigger('click')
      await flushPromises()
      expect(vi.mocked(cvApi.updateVersion).mock.calls[0]![1]).toMatchObject({
        content: { summary: 'Profil **relu**.' },
        settled_gaps: ['texte', 'comp'],
      })
    })

    it('garde sa version sur tous les écarts d’un coup, sans rien reprendre', async () => {
      const { wrapper, dialog } = await openGaps()

      await button(dialog, 'Garder ma version partout').trigger('click')
      await flushPromises()
      expect(cvApi.resyncVersion).not.toHaveBeenCalled()
      expect(wrapper.find('dialog[open]').exists()).toBe(false)
      expect(toast()).toBe('Cette version est à jour')

      await button(wrapper, 'Enregistrer').trigger('click')
      await flushPromises()
      expect(vi.mocked(cvApi.updateVersion).mock.calls[0]![1]).toMatchObject({
        content: { summary: 'Profil fictif.' },
        settled_gaps: ['texte', 'comp'],
      })
    })

    it('annonce la tuile retirée par le dernier écart repris', async () => {
      vi.mocked(cvApi.resyncVersion).mockResolvedValue({
        content: structuredClone(CONTENT),
        layout: { ...version().layout, featured_categories: [] },
        removed_featured_categories: ['Web'],
      })
      const { dialog } = await openGaps()

      await button(dialog, 'Reprendre tout').trigger('click')
      await flushPromises()

      expect(toast()).toBe('Cette version est à jour, Web hors du haut du CV')
    })

    it('relit les écarts quand le CV maître a changé entre-temps', async () => {
      vi.mocked(cvApi.resyncVersion).mockRejectedValue(
        new ApiError('VERSION_GAP_CHANGED', 409, 'Écart changé.'),
      )
      const { dialog } = await openGaps()
      vi.mocked(cvApi.getVersionDiff).mockResolvedValue([GAPS[1]!])

      await button(dialog, 'Reprendre tout').trigger('click')
      await flushPromises()

      expect(dialog.get('.message--error').text()).not.toBe('')
      expect(dialog.findAll('.gap')).toHaveLength(1)
    })

    it('se lisent seulement sur une version envoyée', async () => {
      const { wrapper } = await mountPage({ outdated: true, status: 'sent' })
      expect(wrapper.get('.notice').text()).toContain('Une copie pourra les reprendre')
      await button(wrapper, 'Voir les écarts').trigger('click')

      const dialog = openDialog(wrapper, 'Écarts avec le CV maître')
      expect(dialog.findAll('button').map((b) => b.text())).toEqual(['', 'Fermer'])
    })
  })

  describe('partage', () => {
    const LINK = {
      id: 'l1',
      name: 'Alex Exemple',
      email: 'alex@example.org',
      path: '/p/jeton',
      password: 'Mot-de-passe-fictif-1',
    }

    /** Fills and sends the sharing window. */
    async function sendShare(wrapper: VueWrapper) {
      const dialog = openDialog(wrapper, 'Partager cette version')
      await dialog.get('input[type=text]').setValue(' Alex Exemple ')
      await dialog.get('input[type=email]').setValue('alex@example.org')
      await dialog.get('select').setValue(15)
      await dialog.get('form').trigger('submit')
      await flushPromises()
    }

    beforeEach(() => {
      vi.mocked(sharesApi.createShare).mockResolvedValue({
        expires_at: '2999-01-01T00:00:00Z',
        recipients: [LINK],
      })
    })

    it('dit ce que le client verra, enregistre, partage, puis donne les liens', async () => {
      const { wrapper } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      vi.mocked(sharesApi.listShares).mockResolvedValue([SHARE])

      await button(wrapper, 'Partager').trigger('click')
      await flushPromises()
      const dialog = openDialog(wrapper, 'Partager cette version')
      expect(dialog.text()).toContain(
        'Banque Gamma verra un CV au nom de Camille Exemple : expériences, compétences.',
      )
      expect(button(dialog, 'Enregistrer et partager').exists()).toBe(true)
      await sendShare(wrapper)

      expect(cvApi.updateVersion).toHaveBeenCalledOnce()
      expect(sharesApi.createShare).toHaveBeenCalledWith('v1', {
        recipients: [{ name: 'Alex Exemple', email: 'alex@example.org' }],
        expires_in_days: 15,
        allow_download: false,
      })
      const links = openDialog(wrapper, 'Liens à transmettre')
      expect(links.text()).toContain('/api/p/jeton')
      expect(links.text()).not.toContain(LINK.password)
      expect(wrapper.get('header').text()).toContain('Envoyée')

      // Closed too soon, the links can still be read, until everything was passed on.
      await button(links, 'Fermer').trigger('click')
      await button(wrapper, 'Revoir les liens').trigger('click')
      await button(openDialog(wrapper, 'Liens à transmettre'), 'J’ai tout transmis').trigger(
        'click',
      )
      expect(wrapper.text()).not.toContain('Revoir les liens')
      expect(wrapper.text()).toContain('Alex Exemple')
    })

    it('rattache le client choisi avant de partager une version qui n’en a pas', async () => {
      vi.mocked(listAllClients).mockResolvedValue([{ id: 'cl2', name: 'Enseigne Alpha' }] as never)
      const { wrapper } = await mountPage({ client: null })
      await button(wrapper, 'Partager').trigger('click')
      await flushPromises()
      await flushPromises()
      const dialog = openDialog(wrapper, 'Partager cette version')
      await dialog.get('select').setValue('cl2')
      await dialog.get('select').trigger('change')
      await flushPromises()
      expect(getClient).toHaveBeenCalledWith('cl2')
      await dialog.get('input[type=text]').setValue('Alex Exemple')
      await dialog.get('input[type=email]').setValue('alex@example.org')
      await dialog.get('form').trigger('submit')
      await flushPromises()

      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { client_id: 'cl2' })
      expect(vi.mocked(cvApi.updateVersion).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(sharesApi.createShare).mock.invocationCallOrder[0]!,
      )
    })

    it('garde les liens pas encore transmis quand on partage à d’autres', async () => {
      const { wrapper } = await mountPage({ status: 'sent' })
      await choose(wrapper, 'Partager à d’autres destinataires')
      await sendShare(wrapper)
      await button(openDialog(wrapper, 'Liens à transmettre'), 'Fermer').trigger('click')

      vi.mocked(sharesApi.createShare).mockResolvedValue({
        expires_at: '2999-01-01T00:00:00Z',
        recipients: [{ ...LINK, id: 'l2', name: 'Lou Exemple' }],
      })
      await choose(wrapper, 'Partager à d’autres destinataires')
      await sendShare(wrapper)

      const names = openDialog(wrapper, 'Liens à transmettre').findAll('h3')
      expect(names.map((name) => name.text())).toEqual(['Alex Exemple', 'Lou Exemple'])
    })

    it('affiche et copie un mot de passe', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue()
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
      const { wrapper } = await mountPage({ status: 'sent' })
      await choose(wrapper, 'Partager à d’autres destinataires')
      await sendShare(wrapper)
      const links = openDialog(wrapper, 'Liens à transmettre')

      await button(links, 'Afficher le mot de passe de Alex Exemple').trigger('click')
      expect(links.text()).toContain(LINK.password)
      await button(links, 'Copier le mot de passe de Alex Exemple').trigger('click')
      await flushPromises()
      expect(writeText).toHaveBeenCalledWith(LINK.password)
    })

    it('garde la fenêtre et ce qui est saisi quand le partage échoue', async () => {
      vi.mocked(sharesApi.createShare).mockRejectedValue(
        new ApiError('CONSULTANT_INACTIVE', 409, 'Consultant désactivé.'),
      )
      const { wrapper } = await mountPage()
      await button(wrapper, 'Partager').trigger('click')
      await flushPromises()
      await sendShare(wrapper)

      const dialog = openDialog(wrapper, 'Partager cette version')
      expect(dialog.get('[role=alert]').text()).not.toBe('')
      expect(dialog.get<HTMLInputElement>('input[type=email]').element.value).toBe(
        'alex@example.org',
      )
    })
  })

  describe('actions', () => {
    it('marque la version comme prête, et le défait', async () => {
      const { wrapper } = await mountPage()
      await choose(wrapper, 'Marquer comme prête')

      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { status: 'ready' })
      expect(toast()).toBe('Version prête à partager')
      expect(wrapper.get('header').text()).toContain('Prête')
      useToast().current.value!.undo!()
      await flushPromises()
      expect(cvApi.updateVersion).toHaveBeenLastCalledWith('v1', { status: 'draft' })
    })

    it('renomme la version et change son client', async () => {
      const { wrapper } = await mountPage()
      await choose(wrapper, 'Renommer ou changer de client')
      const dialog = openDialog(wrapper, 'Renommer la version')
      // The current client is offered even once archived.
      expect(dialog.findAll('option').map((o) => o.text())).toEqual([
        'Aucun client',
        'Banque Gamma',
        'Enseigne Alpha',
      ])

      await dialog.get('input').setValue('AO renommé')
      await dialog.get('select').setValue('')
      await dialog.get('form').trigger('submit')
      await flushPromises()

      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', {
        name: 'AO renommé',
        client_id: null,
      })
      expect(wrapper.get('h1').text()).toBe('AO renommé')
      expect(toast()).toBe('Version renommée')
    })

    it('duplique après avoir enregistré, puis ouvre la copie', async () => {
      vi.mocked(cvApi.duplicateVersion).mockResolvedValue(version({ id: 'v2' }))
      const { wrapper, router } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      await choose(wrapper, 'Dupliquer')
      const dialog = openDialog(wrapper, 'Dupliquer la version')
      expect(dialog.get<HTMLInputElement>('input').element.value).toBe('AO fictif, copie')

      expect(button(dialog, 'Enregistrer et dupliquer').exists()).toBe(true)
      await dialog.get('form').trigger('submit')
      await flushPromises()

      expect(cvApi.updateVersion).toHaveBeenCalledOnce()
      expect(cvApi.duplicateVersion).toHaveBeenCalledWith('v1', {
        name: 'AO fictif, copie',
        client_id: 'cl1',
      })
      expect(router.currentRoute.value.params.id).toBe('v2')
      expect(cvApi.getVersion).toHaveBeenLastCalledWith('v2')
    })

    it('enregistre avant de préparer le PDF', async () => {
      vi.mocked(cvApi.versionPdf).mockResolvedValue(new Blob(['pdf']))
      const { wrapper } = await mountPage()
      await wrapper.get('input[aria-label="Afficher Secteurs"]').setValue(false)
      const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:pdf')
      const revokeObjectURL = vi.fn<(url: string) => void>()
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined)

      await choose(wrapper, 'Télécharger le PDF')

      expect(cvApi.updateVersion).toHaveBeenCalledOnce()
      expect(click).toHaveBeenCalledOnce()
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:pdf')
      expect(toast()).toBe('Version enregistrée, puis PDF préparé')
      click.mockRestore()
    })

    it('archive après confirmation et revient au consultant', async () => {
      const { wrapper, router } = await mountPage()
      await choose(wrapper, 'Archiver')
      const dialog = openDialog(wrapper, 'Archiver cette version ?')
      expect(dialog.text()).toContain('n’est ouverte à personne en ce moment')
      expect(cvApi.updateVersion).not.toHaveBeenCalled()

      await button(dialog, 'Archiver').trigger('click')
      await flushPromises()

      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { status: 'archived' })
      expect(router.currentRoute.value.fullPath).toBe('/consultants/c1')
      expect(toast()).toBe('Version archivée')
    })
  })

  describe('version envoyée ou archivée', () => {
    it('se lit avec ses partages, sans rubrique à modifier', async () => {
      vi.mocked(sharesApi.listShares).mockResolvedValue([SHARE])
      const { wrapper } = await mountPage({ status: 'sent' })

      expect(wrapper.find('[data-title]').exists()).toBe(false)
      expect(wrapper.text()).toContain('Le client voit ce CV tel quel')
      expect(wrapper.text()).toContain('Accès ouvert jusqu’au 01/01/2999')
      expect(button(wrapper, 'Dupliquer pour modifier').exists()).toBe(true)
      expect(await menuOf(wrapper)).toEqual([
        'Partager à d’autres destinataires',
        'Télécharger le PDF',
        'Renommer',
      ])
    })

    it('nomme ceux dont l’archivage coupe l’accès', async () => {
      vi.mocked(sharesApi.listShares).mockResolvedValue([SHARE])
      const { wrapper } = await mountPage({ status: 'sent' })
      await button(wrapper, 'Archiver').trigger('click')

      expect(openDialog(wrapper, 'Archiver cette version ?').text()).toContain(
        'est encore ouverte à Alex Exemple. Ces accès seront coupés.',
      )
    })

    it('se renomme sans changer de client', async () => {
      const { wrapper } = await mountPage({ status: 'sent' })
      await choose(wrapper, 'Renommer')
      const dialog = openDialog(wrapper, 'Renommer la version')
      expect(dialog.find('select').exists()).toBe(false)
      await dialog.get('form').trigger('submit')
      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { name: 'AO fictif' })
    })

    it('retire un accès, puis tous, seulement après confirmation', async () => {
      vi.mocked(sharesApi.listShares).mockResolvedValue([SHARE])
      const { wrapper } = await mountPage({ status: 'sent' })

      await button(wrapper, 'Retirer l’accès de Alex Exemple').trigger('click')
      const one = openDialog(wrapper, 'Retirer cet accès ?')
      expect(one.text()).toContain('Alex Exemple ne pourra plus ouvrir « AO fictif »')
      await button(one, 'Garder l’accès').trigger('click')
      expect(sharesApi.revokeRecipient).not.toHaveBeenCalled()

      await button(wrapper, 'Retirer l’accès de Alex Exemple').trigger('click')
      await button(openDialog(wrapper, 'Retirer cet accès ?'), 'Retirer l’accès').trigger('click')
      await flushPromises()
      expect(sharesApi.revokeRecipient).toHaveBeenCalledWith('r1')
      expect(toast()).toBe('Accès retiré')

      await button(wrapper, 'Retirer tous les accès').trigger('click')
      const all = openDialog(wrapper, 'Retirer tous les accès ?')
      expect(all.text()).toContain('C’est définitif')
      await button(all, 'Retirer tous les accès').trigger('click')
      await flushPromises()
      expect(sharesApi.revokeShare).toHaveBeenCalledWith('s1')
    })

    it('ne se supprime qu’archivée, après confirmation', async () => {
      const { wrapper, router } = await mountPage({ status: 'archived' })
      expect(wrapper.text()).toContain('Version archivée : plus personne n’y a accès.')
      expect(wrapper.findAll('.workspace button').map((b) => b.text())).not.toContain('Archiver')

      await choose(wrapper, 'Supprimer définitivement')
      const dialog = openDialog(wrapper, 'Supprimer définitivement ?')
      expect(dialog.text()).toContain('Cette action ne s’annule pas.')
      await button(dialog, 'Supprimer').trigger('click')
      await flushPromises()

      expect(cvApi.deleteVersion).toHaveBeenCalledWith('v1')
      expect(router.currentRoute.value.fullPath).toBe('/consultants/c1')
    })
  })

  describe('lecture seule', () => {
    it.each(['draft', 'ready', 'sent', 'archived'] as const)(
      'une version %s d’un consultant désactivé n’offre aucune écriture',
      async (status) => {
        vi.mocked(sharesApi.listShares).mockResolvedValue([SHARE])
        const { wrapper } = await mountPage({ status, consultant_active: false })

        expect(wrapper.get('.alert').text()).toContain('Consultant désactivé')
        expect(wrapper.get('.alert').text()).toContain('en réactivant son compte')
        const names = wrapper.findAll('.workspace button').map((b) => b.text())
        expect(names).toEqual(['Télécharger le PDF', 'Partages', 'Voir le CV'])
      },
    )

    it('sans le droit d’écrire, montre la version et ses partages', async () => {
      vi.mocked(sharesApi.listShares).mockResolvedValue([SHARE])
      const { wrapper } = await mountPage({}, false)

      expect(wrapper.text()).toContain('Vous pouvez lire cette version, pas la modifier.')
      expect(wrapper.text()).toContain('Alex Exemple')
      expect(wrapper.findAll('.workspace button').map((b) => b.text())).toEqual([
        'Télécharger le PDF',
        'Partages',
        'Voir le CV',
      ])
    })
  })
})
