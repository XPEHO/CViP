import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent, CvVersion, Share } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import VersionView from './VersionView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: 'Profil fictif.',
  ai_expertise: '',
  skills: [
    { name: 'Vue', level: 4, years: 3 },
    { name: 'Node', level: 3, years: 2 },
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
      description: '',
      skills: [],
    },
  ],
  sectors: [],
  interests: '',
}

/** Fictitious version, a fresh copy each time because the page edits it in place. */
function version(values: Partial<CvVersion> = {}): CvVersion {
  return {
    id: 'v1',
    consultant_id: 'c1',
    name: 'AO fictif',
    status: 'draft',
    updated_at: '2027-01-05T10:00:00Z',
    content: structuredClone(CONTENT),
    layout: {
      order: ['summary', 'experience', 'skills'],
      hidden: [],
      featured_categories: [],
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

/** Mounts the page for a user who may or may not write versions. */
async function mountPage(canWrite = true) {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/consultants', name: RouteName.Consultants, component: stub },
      { path: '/consultants/:id', name: RouteName.ConsultantVersions, component: stub },
      { path: '/versions/:id', name: RouteName.Version, component: VersionView, props: true },
    ],
  })
  await router.push('/versions/v1')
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
  const wrapper = mount(VersionView, {
    props: { id: 'v1' },
    global: { plugins: [router, pinia] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

describe('VersionView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.getVersion).mockImplementation(async () => version())
    vi.mocked(cvApi.previewVersion).mockResolvedValue('<p>rendu</p>')
    vi.mocked(cvApi.listShares).mockResolvedValue([])
    vi.mocked(cvApi.publicLinkUrl).mockImplementation((path) => `https://exemple.test${path}`)
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('charge la version, son rendu et ses partages', async () => {
    vi.mocked(cvApi.listShares).mockResolvedValue([SHARE])

    const { wrapper } = await mountPage()

    expect(wrapper.get('.page-header__subtitle').text()).toBe('AO fictif')
    expect(wrapper.get('.page-header__eyebrow').text()).toContain('Camille Exemple')
    expect(wrapper.get('iframe').attributes('srcdoc')).toBe('<p>rendu</p>')
    expect(wrapper.text()).toContain('Alex Exemple')
  })

  it('prévient quand le CV maître a changé depuis la version', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () => version({ outdated: true }))

    const { wrapper } = await mountPage()

    expect(wrapper.get('.alert').text()).toContain('Le CV maître a changé')
  })

  it('resynchronise la version avec le CV maître après confirmation', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () =>
      version({ outdated: true, layout: { ...version().layout, featured_categories: ['Data'] } }),
    )
    vi.mocked(cvApi.resyncVersion).mockResolvedValue({
      ...version({ outdated: false }),
      content: {
        ...structuredClone(CONTENT),
        skills: [{ name: 'Vue', category: 'Full-Stack', level: 4, years: 3 }],
      },
      removed_featured_categories: ['Data'],
    })
    vi.mocked(cvApi.previewVersion)
      .mockResolvedValueOnce('<p>rendu</p>')
      .mockResolvedValue('<p>à jour</p>')
    const { wrapper } = await mountPage()
    expect(wrapper.get('.alert').text()).toContain('Reporter dans cette version')

    await wrapper.get('#resync-open').trigger('click')
    const dialog = wrapper.get('dialog[aria-labelledby]')
    expect(dialog.attributes('open')).toBeDefined()
    expect(dialog.text()).toContain('garde vos choix')
    await wrapper.get('#resync-texts').setValue(true)
    await dialog
      .findAll('button')
      .find((b) => b.text() === 'Reporter dans cette version')!
      .trigger('click')
    await flushPromises()

    expect(cvApi.resyncVersion).toHaveBeenCalledWith('v1', { include_texts: true })
    expect(wrapper.find('.alert').exists()).toBe(false)
    expect(wrapper.findAll('.categories label').map((label) => label.text())).toEqual([
      'Full-Stack',
    ])
    expect(wrapper.get('iframe').attributes('srcdoc')).toBe('<p>à jour</p>')
    expect(wrapper.get('output').text()).toBe(
      'Version resynchronisée avec le CV maître. Catégorie retirée des tuiles : Data.',
    )
  })

  it('dessine les écarts avec le CV maître dans les champs de la version', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () =>
      version({
        outdated: true,
        layout: { ...version().layout, order: ['summary', 'experience', 'skills', 'sectors'] },
      }),
    )
    vi.mocked(cvApi.getVersionDiff).mockResolvedValue([
      {
        section: 'summary',
        entries: [
          {
            kind: 'modified',
            name: 'summary',
            changes: [{ field: 'summary', before: 'Profil fictif.', after: 'Profil du maître.' }],
          },
        ],
      },
      { section: 'skills', entries: [{ kind: 'added', name: 'Kafka' }] },
      { section: 'experiences', entries: [{ kind: 'removed', name: 'Client A (2020-01-01)' }] },
      { section: 'sectors', entries: [{ kind: 'added', name: 'Banque' }] },
    ])
    const { wrapper } = await mountPage()

    // Hidden, and not even read, until asked for.
    expect(cvApi.getVersionDiff).not.toHaveBeenCalled()
    expect(wrapper.find('.gap').exists()).toBe(false)
    expect(wrapper.get('#diff-toggle').text()).toBe('Afficher les écarts')

    await wrapper.get('#diff-toggle').trigger('click')
    await flushPromises()

    expect(cvApi.getVersionDiff).toHaveBeenCalledWith('v1')

    expect(wrapper.get('.gap').text()).toContain('du maître')
    expect(wrapper.get('.gap').text()).toContain('Modifié dans le CV maître')
    expect(wrapper.get('.skills .gap-box--added').text()).toContain('Kafka')
    expect(wrapper.get('.skills .gap-box--added').text()).toContain('Ajouté au CV maître')
    expect(wrapper.get('.experience.gap-box--removed').text()).toContain('Supprimé du CV maître')
    // A section the editor does not edit is drawn under its row of the section list.
    expect(wrapper.get('.sections .gap-box--added').text()).toContain('Banque')

    await wrapper.get('#diff-toggle').trigger('click')

    expect(wrapper.find('.gap').exists()).toBe(false)
    expect(wrapper.find('.skills .gap-box--added').exists()).toBe(false)
    expect(wrapper.find('.sections .gap-box').exists()).toBe(false)
    expect(wrapper.get('#diff-toggle').text()).toBe('Afficher les écarts')
  })

  it('ne demande pas les écarts d’une version à jour', async () => {
    const { wrapper } = await mountPage()

    expect(cvApi.getVersionDiff).not.toHaveBeenCalled()
    expect(wrapper.find('#diff-toggle').exists()).toBe(false)
  })

  it('propose d’afficher les écarts même quand la version est figée, sans « Reporter »', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () =>
      version({ status: 'sent', outdated: true }),
    )
    const { wrapper } = await mountPage()
    expect(wrapper.find('#diff-toggle').exists()).toBe(true)
    expect(wrapper.find('#resync-open').exists()).toBe(false)
  })

  it('annule le report sans rien changer et rend le focus au bouton', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () => version({ outdated: true }))
    const { wrapper } = await mountPage()

    await wrapper.get('#resync-open').trigger('click')
    const dialog = wrapper.get('dialog[aria-labelledby]')
    await dialog
      .findAll('button')
      .find((b) => b.text() === 'Annuler')!
      .trigger('click')
    await flushPromises()

    expect(dialog.attributes('open')).toBeUndefined()
    expect(document.activeElement).toBe(wrapper.get('#resync-open').element)
    expect(cvApi.resyncVersion).not.toHaveBeenCalled()
  })

  it('ne resynchronise pas une version envoyée ou archivée et propose de la dupliquer', async () => {
    for (const status of ['sent', 'archived'] as const) {
      vi.mocked(cvApi.getVersion).mockImplementation(async () =>
        version({ status, outdated: true }),
      )

      const { wrapper } = await mountPage()

      expect(wrapper.find('#resync-open').exists()).toBe(false)
      expect(wrapper.get('.alert').text()).toContain('dupliquez-la')
      wrapper.unmount()
    }
  })

  describe('version envoyée', () => {
    beforeEach(() => {
      vi.mocked(cvApi.getVersion).mockImplementation(async () => version({ status: 'sent' }))
      vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
        ...version({ status: 'sent' }),
        ...values,
      }))
    })

    it('s’affiche en lecture seule, sauf son nom et son statut, et propose de la dupliquer', async () => {
      vi.mocked(cvApi.listShares).mockResolvedValue([SHARE])

      const { wrapper } = await mountPage()

      const [version_, content, layout] = wrapper.findAll('fieldset.card')
      expect(version_!.attributes('disabled')).toBeUndefined()
      expect(content!.attributes('disabled')).toBeDefined()
      expect(layout!.attributes('disabled')).toBeDefined()
      expect(wrapper.get('.locked-notice').text()).toContain('Version envoyée')
      expect(wrapper.get('.locked-notice').text()).toContain('dupliquez-la')
      expect(wrapper.findAll('#status option').map((o) => o.text())).toEqual([
        'Envoyée',
        'Archivée',
      ])
      expect(wrapper.find('#status').attributes('disabled')).toBeUndefined()
      const labels = wrapper.findAll('.actions > button').map((b) => b.text())
      expect(labels).toContain('Dupliquer')
      expect(labels).not.toContain('Reporter dans cette version')
      // Sharing to other recipients and revoking stay possible.
      expect(wrapper.find('.share__new form').exists()).toBe(true)
      expect(wrapper.find('button[aria-label^="Révoquer"]').exists()).toBe(true)
    })

    it('n’envoie que le nom et le statut à l’enregistrement', async () => {
      const { wrapper } = await mountPage()

      await wrapper.get('#name').setValue('AO renommé')
      await wrapper.get('#version-form').trigger('submit')
      await flushPromises()

      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', { name: 'AO renommé', status: 'sent' })
      expect(wrapper.get('output').text()).toBe('Version enregistrée.')
    })

    it('n’archive qu’après confirmation, qui prévient que les liens actifs seront coupés', async () => {
      vi.mocked(cvApi.listShares).mockResolvedValue([SHARE])
      const { wrapper } = await mountPage()

      await wrapper.get('#status').setValue('archived')
      await wrapper.get('#version-form').trigger('submit')

      const dialog = wrapper.get('#archive-dialog')
      expect(dialog.attributes('open')).toBeDefined()
      expect(dialog.text()).toContain('Archiver cette version ?')
      expect(dialog.text()).toContain('1 lien actif sera coupé')
      expect(dialog.text()).toContain('n’est plus disponible')
      expect(cvApi.updateVersion).not.toHaveBeenCalled()
    })

    it('annuler l’archivage ne change rien et garde le statut enregistré', async () => {
      const { wrapper } = await mountPage()
      await wrapper.get('#status').setValue('archived')
      await wrapper.get('#version-form').trigger('submit')

      await wrapper
        .get('#archive-dialog')
        .findAll('button')
        .find((b) => b.text() === 'Annuler')!
        .trigger('click')
      await flushPromises()

      expect(cvApi.updateVersion).not.toHaveBeenCalled()
      expect((wrapper.get('#status').element as HTMLSelectElement).value).toBe('sent')
    })

    it('archive après confirmation : lien coupés, partage retiré, version en lecture seule', async () => {
      const revoked: Share = {
        ...SHARE,
        revoked_at: '2027-02-01T00:00:00Z',
        recipients: SHARE.recipients.map((r) => ({ ...r, revoked_at: '2027-02-01T00:00:00Z' })),
      }
      vi.mocked(cvApi.listShares).mockResolvedValueOnce([SHARE]).mockResolvedValue([revoked])
      vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
        ...version({ status: 'sent' }),
        ...values,
      }))
      const { wrapper } = await mountPage()
      await wrapper.get('#status').setValue('archived')
      await wrapper.get('#version-form').trigger('submit')

      await wrapper
        .get('#archive-dialog')
        .findAll('button')
        .find((b) => b.text() === 'Archiver')!
        .trigger('click')
      await flushPromises()

      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', {
        name: 'AO fictif',
        status: 'archived',
      })
      expect(cvApi.listShares).toHaveBeenCalledTimes(2)
      expect(wrapper.get('output').text()).toContain('liens sont coupés')
      expect(wrapper.find('.share__new form').exists()).toBe(false)
      expect(wrapper.get('.share__archived').text()).toContain('ne se partage plus')
      expect(wrapper.get('.share__sent').text()).toContain('Révoqué')
      expect(wrapper.get('#status').attributes('disabled')).toBeDefined()
    })
  })

  describe('version archivée', () => {
    beforeEach(() => {
      vi.mocked(cvApi.getVersion).mockImplementation(async () => version({ status: 'archived' }))
    })

    it('ne se modifie que par son nom, ne se partage plus et se duplique', async () => {
      vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
        ...version({ status: 'archived' }),
        ...values,
      }))
      const { wrapper } = await mountPage()

      expect(wrapper.get('.locked-notice').text()).toContain('Version archivée')
      expect(wrapper.get('.locked-notice').text()).toContain('liens sont coupés')
      expect(wrapper.findAll('#status option').map((o) => o.text())).toEqual(['Archivée'])
      expect(wrapper.get('#status').attributes('disabled')).toBeDefined()
      expect(wrapper.get('#name').attributes('disabled')).toBeUndefined()
      expect(wrapper.find('.share__new form').exists()).toBe(false)
      expect(wrapper.findAll('.actions > button').map((b) => b.text())).toContain('Dupliquer')

      await wrapper.get('#name').setValue('Archive renommée')
      await wrapper.get('#version-form').trigger('submit')
      await flushPromises()

      // Already archived: no confirmation, only the name and the status travel.
      expect(wrapper.find('#archive-dialog[open]').exists()).toBe(false)
      expect(cvApi.updateVersion).toHaveBeenCalledWith('v1', {
        name: 'Archive renommée',
        status: 'archived',
      })
    })
  })

  describe('consultant désactivé', () => {
    it.each(['draft', 'ready', 'sent', 'archived'] as const)(
      'une version %s passe en lecture seule, sans action d’écriture',
      async (status) => {
        vi.mocked(cvApi.getVersion).mockImplementation(async () =>
          version({ status, outdated: true, consultant_active: false }),
        )

        const { wrapper } = await mountPage()

        expect(wrapper.findAll('fieldset.card[disabled]')).toHaveLength(3)
        expect(wrapper.findAll('.actions > button').map((b) => b.text())).toEqual([
          'Prévisualiser en HTML',
          'Exporter en PDF',
        ])
        expect(wrapper.find('#status-hint').exists()).toBe(false)
        expect(wrapper.find('.share__new form').exists()).toBe(false)
        expect(wrapper.get('.share__inactive').text()).toContain('ne se partage plus')
      },
    )

    it('l’explique à la place des messages qui proposent de dupliquer ou de resynchroniser', async () => {
      vi.mocked(cvApi.getVersion).mockImplementation(async () =>
        version({ status: 'sent', outdated: true, consultant_active: false }),
      )

      const { wrapper } = await mountPage()

      const alerts = wrapper.findAll('.alert')
      expect(alerts).toHaveLength(1)
      expect(alerts[0]!.text()).toContain('Consultant désactivé')
      expect(alerts[0]!.text()).toContain('ne se modifie, ne se duplique ni ne se partage plus')
      expect(alerts[0]!.text()).toContain('réactivation de son compte')
      expect(wrapper.text()).not.toContain('dupliquez-la')
      expect(wrapper.text()).not.toContain('Dupliquez-la')
    })

    it('l’explique aussi à qui ne peut que lire, sans parler de réactivation', async () => {
      vi.mocked(cvApi.getVersion).mockImplementation(async () =>
        version({ consultant_active: false }),
      )

      const { wrapper } = await mountPage(false)

      expect(wrapper.get('.alert').text()).toContain('Consultant désactivé')
      expect(wrapper.get('.alert').text()).not.toContain('réactivation')
      expect(wrapper.find('.share__inactive').exists()).toBe(false)
    })

    it('un consultant actif ne change rien à la page', async () => {
      vi.mocked(cvApi.getVersion).mockImplementation(async () =>
        version({ consultant_active: true }),
      )

      const { wrapper } = await mountPage()

      expect(wrapper.text()).not.toContain('Consultant désactivé')
      expect(wrapper.find('#version-save').exists()).toBe(true)
      expect(wrapper.find('.share__new form').exists()).toBe(true)
    })
  })

  it('archiver un brouillon sans lien actif le dit dans la confirmation', async () => {
    const { wrapper } = await mountPage()

    await wrapper.get('#status').setValue('archived')
    await wrapper.get('#version-form').trigger('submit')

    expect(wrapper.get('#archive-dialog').text()).toContain('Aucun lien actif')
  })

  it('un brouillon enregistre toujours son contenu et sa présentation', async () => {
    vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
      ...version(),
      ...values,
    }))
    const { wrapper } = await mountPage()

    await wrapper.get('#version-form').trigger('submit')
    await flushPromises()

    expect(Object.keys(vi.mocked(cvApi.updateVersion).mock.calls[0]![1]!).sort()).toEqual([
      'content',
      'layout',
      'name',
      'status',
    ])
  })

  it('enregistre le nom, le statut, le contenu et la présentation modifiés', async () => {
    vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
      ...version(),
      ...values,
    }))
    const { wrapper } = await mountPage()

    await wrapper.get('#name').setValue('AO Banque')
    await wrapper.get('#status').setValue('ready')
    await wrapper.get('#summary').setValue('Nouvelle synthèse.')
    await wrapper.get('#anonymized').setValue(true)
    await wrapper.get('#exp-0').setValue(false)
    await wrapper.get('#skill-1').setValue(false)
    await wrapper.get('#section-skills').setValue(false)
    await wrapper
      .get('button[aria-label="Déplacer Compétences"]')
      .trigger('keydown', { key: 'ArrowUp' })
    await wrapper.get('#version-form').trigger('submit')
    await flushPromises()

    const [id, values] = vi.mocked(cvApi.updateVersion).mock.calls[0]!
    expect(id).toBe('v1')
    expect(values).toMatchObject({ name: 'AO Banque', status: 'ready' })
    expect(values!.content!.summary).toBe('Nouvelle synthèse.')
    expect(values!.content!.experiences[0]!.hidden).toBe(true)
    expect(values!.content!.skills[1]!.hidden).toBe(true)
    expect(values!.layout).toEqual({
      order: ['summary', 'skills', 'experience'],
      hidden: ['skills'],
      featured_categories: [],
      anonymized: true,
    })
    expect(wrapper.get('output').text()).toBe('Version enregistrée.')
    expect(cvApi.previewVersion).toHaveBeenCalledTimes(2)
  })

  it('actualise l’aperçu avec les modifications non enregistrées et le dit', async () => {
    vi.mocked(cvApi.previewVersionDraft).mockResolvedValue('<p>brouillon</p>')
    const { wrapper } = await mountPage()
    expect(wrapper.text()).not.toContain('Aperçu non enregistré')

    await wrapper.get('#summary').setValue('Synthèse en cours.')
    const refresh = wrapper.findAll('button').find((b) => b.text() === 'Actualiser l’aperçu')!
    await refresh.trigger('click')
    await flushPromises()

    const [id, draft] = vi.mocked(cvApi.previewVersionDraft).mock.calls[0]!
    expect(id).toBe('v1')
    expect(draft.content.summary).toBe('Synthèse en cours.')
    expect(wrapper.get('iframe').attributes('srcdoc')).toBe('<p>brouillon</p>')
    expect(wrapper.get('.preview__note').text()).toContain('Aperçu non enregistré')
    expect(cvApi.updateVersion).not.toHaveBeenCalled()
  })

  it('« Prévisualiser en HTML » montre les modifications en cours', async () => {
    vi.mocked(cvApi.previewVersionDraft).mockResolvedValue('<p>grand brouillon</p>')
    HTMLDialogElement.prototype.showModal = vi.fn<() => void>()
    const { wrapper } = await mountPage()

    await wrapper.get('#summary').setValue('Synthèse en cours.')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Prévisualiser en HTML')!
      .trigger('click')
    await flushPromises()

    expect(cvApi.previewVersionDraft).toHaveBeenCalledOnce()
    expect(wrapper.get('dialog iframe').attributes('srcdoc')).toBe('<p>grand brouillon</p>')
  })

  it('affiche l’erreur de la route d’aperçu sans casser la page', async () => {
    vi.mocked(cvApi.previewVersionDraft).mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 400, 'Contenu invalide'),
    )
    const { wrapper } = await mountPage()

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Actualiser l’aperçu')!
      .trigger('click')
    await flushPromises()

    expect(wrapper.get('output').text()).toContain('Contenu invalide')
    expect(wrapper.get('iframe').attributes('srcdoc')).toBe('<p>rendu</p>')
    expect(wrapper.find('.preview__note').exists()).toBe(false)
  })

  it('une version envoyée garde son aperçu enregistré, sans appel de brouillon', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () => version({ status: 'sent' }))
    const { wrapper } = await mountPage()

    expect(wrapper.findAll('button').some((b) => b.text() === 'Actualiser l’aperçu')).toBe(false)
    expect(cvApi.previewVersionDraft).not.toHaveBeenCalled()
  })

  it('réécrit le titre, met en avant une compétence et réordonne les expériences', async () => {
    const second = { ...CONTENT.experiences[0]!, company: 'Client B', title: 'Tech lead' }
    vi.mocked(cvApi.getVersion).mockImplementation(async () => {
      const loaded = version()
      loaded.content.experiences.push(structuredClone(second))
      return loaded
    })
    vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
      ...version(),
      ...values,
    }))
    const { wrapper } = await mountPage()

    await wrapper.get('#job-title').setValue('Tech lead Vue')
    await wrapper.get('#skill-featured-1').setValue(true)
    await wrapper.get('button[aria-label="Descendre l’expérience Dev"]').trigger('click')
    await wrapper.get('#version-form').trigger('submit')
    await flushPromises()

    const values = vi.mocked(cvApi.updateVersion).mock.calls[0]![1]!
    expect(values.content!.job_title).toBe('Tech lead Vue')
    expect(values.content!.skills.map((skill) => skill.featured)).toEqual([undefined, true])
    expect(values.content!.experiences.map((e) => e.company)).toEqual(['Client B', 'Client A'])
  })

  it('ne met pas en avant une compétence masquée', async () => {
    const { wrapper } = await mountPage()
    const featured = wrapper.get<HTMLInputElement>('#skill-featured-0')
    expect(featured.attributes('aria-label')).toBe('Mettre en avant Vue')
    await featured.setValue(true)

    await wrapper.get('#skill-0').setValue(false)

    expect(featured.element.disabled).toBe(true)
    expect(featured.element.checked).toBe(false)
  })

  it('met en avant 5 compétences au plus', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () => {
      const loaded = version()
      loaded.content.skills = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => ({
        name,
        level: null,
        years: null,
        featured: i < 5,
      }))
      return loaded
    })
    const { wrapper } = await mountPage()
    const last = wrapper.get<HTMLInputElement>('#skill-featured-5')
    expect(last.element.disabled).toBe(true)
    expect(wrapper.get('#featured-hint').text()).toContain('5 au plus')

    await wrapper.get('#skill-featured-0').setValue(false)

    expect(last.element.disabled).toBe(false)
  })

  it('explique d’où viennent les catégories quand aucune compétence affichée n’en a', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.text()).toContain('Catégories mises en avant')
    expect(wrapper.find('.categories').exists()).toBe(false)
    expect(wrapper.get('#categories-empty').text()).toContain('référentiel de compétences')
    expect(wrapper.get('#categories-empty').text()).toContain('resynchronisation')
  })

  it('met en avant 3 catégories de compétences affichées au plus, pour les tuiles', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () => {
      const loaded = version()
      loaded.content.skills = [
        { name: 'Vue', category: 'Front-end', level: null, years: null },
        { name: 'Node', category: 'Back-end', level: null, years: null },
        { name: 'Docker', category: 'DevOps', level: null, years: null },
        { name: 'Kafka', category: 'Data', level: null, years: null },
        { name: 'Cobol', category: 'Legacy', level: null, years: null, hidden: true },
        { name: 'React', category: 'Front-end', level: null, years: null },
      ]
      return loaded
    })
    vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
      ...version(),
      ...values,
    }))
    const { wrapper } = await mountPage()

    expect(wrapper.findAll('.categories label').map((label) => label.text())).toEqual([
      'Front-end',
      'Back-end',
      'DevOps',
      'Data',
    ])
    for (const i of [0, 2, 3]) await wrapper.get(`#category-${i}`).setValue(true)
    expect(wrapper.get<HTMLInputElement>('#category-1').element.disabled).toBe(true)
    await wrapper.get('#category-0').setValue(false)
    expect(wrapper.get<HTMLInputElement>('#category-1').element.disabled).toBe(false)
    await wrapper.get('#version-form').trigger('submit')
    await flushPromises()

    const values = vi.mocked(cvApi.updateVersion).mock.calls[0]![1]!
    expect(values.layout!.featured_categories).toEqual(['DevOps', 'Data'])
  })

  it('retire une catégorie mise en avant dont toutes les compétences sont masquées', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () => {
      const loaded = version()
      loaded.content.skills = [
        { name: 'Vue', category: 'Front-end', level: null, years: null },
        { name: 'Node', category: 'Back-end', level: null, years: null },
        { name: 'Docker', category: 'DevOps', level: null, years: null },
        { name: 'Kafka', category: 'Data', level: null, years: null },
      ]
      loaded.layout.featured_categories = ['Front-end', 'DevOps', 'Data']
      return loaded
    })
    vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
      ...version(),
      ...values,
    }))
    const { wrapper } = await mountPage()
    expect(wrapper.get<HTMLInputElement>('#category-1').element.disabled).toBe(true)

    await wrapper.get('#skill-3').setValue(false)

    expect(wrapper.get<HTMLInputElement>('#category-1').element.disabled).toBe(false)
    await wrapper.get('#version-form').trigger('submit')
    await flushPromises()
    const values = vi.mocked(cvApi.updateVersion).mock.calls[0]![1]!
    expect(values.layout!.featured_categories).toEqual(['Front-end', 'DevOps'])
  })

  it('garde le profil en tête et déplace les formations, certifications et langues ensemble', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () =>
      version({
        layout: {
          order: ['summary', 'experience', 'education', 'skills', 'languages', 'certifications'],
          hidden: [],
          featured_categories: [],
          anonymized: false,
        },
      }),
    )
    vi.mocked(cvApi.updateVersion).mockImplementation(async (_id, values) => ({
      ...version(),
      ...values,
    }))
    const { wrapper } = await mountPage()

    expect(wrapper.find('button[aria-label="Déplacer Profil"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-sort-item] .sections__name').map((row) => row.text())).toEqual([
      'Expériences',
      'Formations, certifications & langues',
      'Compétences',
    ])
    await wrapper.get('#section-languages').setValue(false)
    await wrapper
      .get('button[aria-label="Déplacer Formations, certifications & langues"]')
      .trigger('keydown', { key: 'ArrowUp' })
    await wrapper.get('#version-form').trigger('submit')
    await flushPromises()

    const values = vi.mocked(cvApi.updateVersion).mock.calls[0]![1]!
    expect(values.layout!.order).toEqual([
      'summary',
      'education',
      'certifications',
      'languages',
      'experience',
      'skills',
    ])
    expect(values.layout!.hidden).toEqual(['languages'])
  })

  it('réaffiche une rubrique masquée', async () => {
    vi.mocked(cvApi.getVersion).mockImplementation(async () =>
      version({
        layout: {
          order: ['summary'],
          hidden: ['summary'],
          featured_categories: [],
          anonymized: false,
        },
      }),
    )
    const { wrapper } = await mountPage()
    expect(wrapper.get('.check--boxed:has(#section-summary)').text()).toContain('Masquée')

    await wrapper.get('#section-summary').setValue(true)

    expect(wrapper.get('.check--boxed:has(#section-summary)').text()).toContain('Affichée')
  })

  it('est en lecture seule sans le droit d’écrire des versions', async () => {
    vi.mocked(cvApi.listShares).mockResolvedValue([SHARE])

    const { wrapper } = await mountPage(false)

    expect(wrapper.findAll('fieldset[disabled]')).toHaveLength(3)
    const labels = wrapper.findAll('.actions > button').map((b) => b.text())
    expect(labels).toEqual(['Prévisualiser en HTML', 'Exporter en PDF'])
    expect(wrapper.find('button[aria-label^="Révoquer"]').exists()).toBe(false)
  })

  it('télécharge le PDF de la version', async () => {
    vi.mocked(cvApi.versionPdf).mockResolvedValue(new Blob(['pdf']))
    const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:pdf')
    const revokeObjectURL = vi.fn<(url: string) => void>()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const { wrapper } = await mountPage()

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Exporter en PDF')!
      .trigger('click')
    await flushPromises()

    expect(cvApi.versionPdf).toHaveBeenCalledWith('v1')
    expect(click).toHaveBeenCalled()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:pdf')
    click.mockRestore()
  })

  it('duplique la version et ouvre la copie', async () => {
    vi.mocked(cvApi.duplicateVersion).mockResolvedValue(version({ id: 'v2' }))
    const { wrapper, router } = await mountPage()

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Dupliquer')!
      .trigger('click')
    await flushPromises()

    expect(cvApi.duplicateVersion).toHaveBeenCalledWith('v1')
    expect(router.currentRoute.value.params.id).toBe('v2')
    expect(cvApi.getVersion).toHaveBeenCalledTimes(2)
  })

  it('partage la version, montre les liens et la passe à « Envoyée »', async () => {
    vi.mocked(cvApi.createShare).mockResolvedValue({
      expires_at: '2999-01-01T00:00:00Z',
      recipients: [
        {
          id: 'l1',
          name: 'Alex Exemple',
          email: 'alex@example.org',
          path: '/p/jeton',
          password: 'Mot-de-passe-fictif-1',
        },
      ],
    })
    vi.mocked(cvApi.listShares).mockResolvedValueOnce([]).mockResolvedValue([SHARE])
    const { wrapper } = await mountPage()

    await wrapper.get('#r-name-0').setValue('Alex Exemple')
    await wrapper.get('#r-email-0').setValue('alex@example.org')
    await wrapper.get('.share__new form').trigger('submit')
    await flushPromises()

    expect(cvApi.createShare).toHaveBeenCalledWith('v1', {
      recipients: [{ name: 'Alex Exemple', email: 'alex@example.org' }],
      expires_in_days: 30,
      allow_download: false,
    })
    expect(wrapper.get('[aria-label="Liens générés"]').text()).toContain(
      'https://exemple.test/p/jeton',
    )
    expect((wrapper.get('#status').element as HTMLSelectElement).value).toBe('sent')
  })

  it('révoque un destinataire puis un partage entier', async () => {
    vi.mocked(cvApi.listShares).mockResolvedValue([SHARE])
    vi.mocked(cvApi.revokeRecipient).mockResolvedValue()
    vi.mocked(cvApi.revokeShare).mockResolvedValue()
    const { wrapper } = await mountPage()

    await wrapper.get('button[aria-label="Révoquer le lien de Alex Exemple"]').trigger('click')
    await flushPromises()
    expect(cvApi.revokeRecipient).toHaveBeenCalledWith('r1')

    await wrapper.get('.share__head button').trigger('click')
    await flushPromises()
    expect(cvApi.revokeShare).toHaveBeenCalledWith('s1')
    expect(wrapper.get('output').text()).toBe('Accès révoqué.')
  })

  it('affiche l’erreur du serveur quand la version ne se charge pas', async () => {
    vi.mocked(cvApi.getVersion).mockRejectedValue(
      new ApiError('VERSION_NOT_FOUND', 404, 'Version introuvable.'),
    )

    const { wrapper } = await mountPage()

    expect(wrapper.get('output').text()).toBe('Version introuvable.')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
