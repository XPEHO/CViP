import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { Router } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import * as levelsApi from '@/api/referentials/skill-levels.api'
import type { CvContent } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import MyCvView from './MyCvView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/referentials/skill-levels.api')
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
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: [],
  interests: '',
}

/** Page reached from « Mon CV », to test leaving it. */
const Elsewhere = { render: () => h('p', 'Ailleurs') }

let router: Router

/** Mounts the page for a consultant, inside a router so that leaving it can be tested. */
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
      { path: '/mon-cv/formations', name: RouteName.MyTraining, component: Elsewhere },
      { path: '/mon-cv/competences', name: RouteName.MySkills, component: Elsewhere },
      { path: '/connexion', name: RouteName.Login, component: Elsewhere },
    ],
  })
  await router.push('/mon-cv')
  await router.isReady()
  return mount(defineComponent({ render: () => h(RouterView) }), {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
}

/** Starts leaving the page for the training screen; resolves once the navigation is settled. */
async function leave() {
  const navigation = router.push({ name: RouteName.MyTraining })
  await flushPromises()
  return navigation
}

// Each page listens to `beforeunload` until unmounted.
enableAutoUnmount(afterEach)

describe('MyCvView', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: structuredClone(CONTENT),
      updated_at: '2027-01-05T10:00:00Z',
      confirmed_at: null,
    })
    vi.mocked(cvApi.listVersions).mockResolvedValue([])
    vi.mocked(cvApi.listShares).mockResolvedValue([])
    vi.mocked(levelsApi.listSkillLevels).mockResolvedValue([
      { id: 'l4', label_fr: 'Confirmé', label_en: null, rank: 4, active: true },
    ])
  })

  it('résume les compétences et leur niveau en texte, modifiées sur leur propre écran', async () => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: { ...structuredClone(CONTENT), skills: [{ name: 'Vue.js', level: 4, years: 6 }] },
      updated_at: '2027-01-05T10:00:00Z',
      confirmed_at: null,
    })
    const wrapper = await mountPage()
    await flushPromises()

    const summary = wrapper.get('section[aria-labelledby="skills-summary-title"]')
    expect(summary.get('li').text()).toContain('Vue.js')
    expect(summary.get('.meter__text').text()).toBe('Confirmé')
    expect(summary.get('a').text()).toBe('Gérer mes compétences')
  })

  it('résume diplômes et certifications, modifiés sur leur propre écran', async () => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: {
        ...structuredClone(CONTENT),
        education: [{ degree: 'Master fictif', school: null, year: 2014 }],
      },
      updated_at: '2027-01-05T10:00:00Z',
      confirmed_at: null,
    })
    const wrapper = await mountPage()
    await flushPromises()

    const summary = wrapper.get('section[aria-labelledby="training-summary-title"]')
    expect(summary.text()).toContain('Master fictif')
    expect(summary.text()).toContain('Gérer les formations et certifications')
  })

  it('montre à qui le CV a été partagé, version par version', async () => {
    vi.mocked(cvApi.listVersions).mockResolvedValue([
      {
        id: 'v1',
        consultant_id: 'c1',
        client: null,
        name: 'AO Banque',
        status: 'sent',
        updated_at: '',
      },
      {
        id: 'v2',
        consultant_id: 'c1',
        client: null,
        name: 'Brouillon',
        status: 'draft',
        updated_at: '',
      },
    ])
    vi.mocked(cvApi.listShares).mockImplementation(async (versionId) =>
      versionId === 'v1'
        ? [
            {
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
                  views: 1,
                  downloads: 0,
                  last_viewed_at: null,
                },
              ],
            },
          ]
        : [],
    )
    const wrapper = await mountPage()
    await flushPromises()

    expect(cvApi.listVersions).toHaveBeenCalledWith('c1')
    const shares = wrapper.get('section[aria-labelledby="shares-title"]')
    expect(shares.findAll('h3').map((h) => h.text())).toEqual(['AO Banque'])
    expect(shares.text()).toContain('Alex Exemple')
  })

  it('garde le CV modifiable si les partages ne se chargent pas', async () => {
    vi.mocked(cvApi.listVersions).mockRejectedValue(
      new ApiError('NETWORK_ERROR', 0, 'Serveur injoignable.'),
    )
    const wrapper = await mountPage()
    await flushPromises()

    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.find('section[aria-labelledby="shares-title"]').exists()).toBe(false)
  })

  it('charge le CV maître du consultant connecté et affiche sa dernière mise à jour', async () => {
    const wrapper = await mountPage()
    await flushPromises()

    expect(cvApi.getMasterCv).toHaveBeenCalledWith('c1')
    expect(wrapper.text()).toContain('Dernière mise à jour')
    expect((wrapper.get('#job-title').element as HTMLInputElement).value).toBe('Développeuse')
  })

  it('enregistre le CV', async () => {
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) => ({
      content,
      updated_at: '2027-01-06T10:00:00Z',
      confirmed_at: null,
    }))
    const wrapper = await mountPage()
    await flushPromises()

    await wrapper.get('#job-title').setValue('Architecte')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.saveMasterCv).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ job_title: 'Architecte' }),
    )
    expect(wrapper.get('output').text()).toBe('CV enregistré.')
  })

  describe('confirmation', () => {
    /** The confirmation button, if the page shows it. */
    const button = (wrapper: Awaited<ReturnType<typeof mountPage>>) =>
      wrapper.findAll('button').find((b) => b.text() === 'Mon CV est à jour')

    /** Serves the CV as last changed at `updatedAt` and confirmed at `confirmedAt`. */
    const serve = (updatedAt: string, confirmedAt: string | null) =>
      vi.mocked(cvApi.getMasterCv).mockResolvedValue({
        content: structuredClone(CONTENT),
        updated_at: updatedAt,
        confirmed_at: confirmedAt,
      })

    it('déclare le CV à jour sans l’enregistrer et l’affiche', async () => {
      serve('2020-01-05T10:00:00Z', null)
      const now = new Date()
      vi.mocked(cvApi.confirmMasterCv).mockResolvedValue({ confirmed_at: now.toISOString() })
      const wrapper = await mountPage()
      await flushPromises()

      await button(wrapper)!.trigger('click')
      await flushPromises()

      expect(cvApi.confirmMasterCv).toHaveBeenCalledWith('c1', '2020-01-05T10:00:00Z')
      expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
      expect(wrapper.get('output').text()).toBe('C’est noté : votre CV est à jour.')
      expect(wrapper.get('.page-header .badge').text()).toBe(
        `À jour, confirmé le ${now.toLocaleDateString('fr-FR')}`,
      )
      expect(wrapper.get('.page-header .badge').classes()).toContain('badge--success')
    })

    it('reste affiché mais désactivé tant que des modifications ne sont pas enregistrées', async () => {
      const wrapper = await mountPage()
      await flushPromises()
      expect(button(wrapper)!.attributes('disabled')).toBeUndefined()

      await wrapper.get('#job-title').setValue('Architecte')

      expect(button(wrapper)!.attributes('disabled')).toBeDefined()
    })

    it('redonne la date de modification quand elle est postérieure à la confirmation', async () => {
      vi.mocked(cvApi.getMasterCv).mockResolvedValue({
        content: structuredClone(CONTENT),
        updated_at: '2027-01-05T10:00:00Z',
        confirmed_at: '2026-06-01T10:00:00Z',
      })
      const wrapper = await mountPage()
      await flushPromises()

      expect(wrapper.get('.page-header .badge').text()).toContain('Dernière mise à jour')
    })

    it('demande de revérifier quand la confirmation est ancienne', async () => {
      serve('2019-01-05T10:00:00Z', '2020-04-16T10:00:00Z')
      const wrapper = await mountPage()
      await flushPromises()

      const badge = wrapper.get('.page-header .badge')
      expect(badge.text()).toBe('Confirmé le 16/04/2020, à revérifier')
      expect(badge.classes()).toContain('badge--warning')
    })

    describe('quand le CV a été modifié depuis son ouverture', () => {
      const conflict = new ApiError('CV_CONFLICT', 409, 'Ce CV a été modifié.')

      it('ne le déclare pas à jour, l’affiche tel qu’il est maintenant et le dit', async () => {
        vi.mocked(cvApi.confirmMasterCv).mockRejectedValue(conflict)
        const wrapper = await mountPage()
        await flushPromises()
        vi.mocked(cvApi.getMasterCv).mockResolvedValue({
          content: { ...structuredClone(CONTENT), job_title: 'Intitulé posé par un autre' },
          updated_at: '2027-01-07T10:00:00Z',
          confirmed_at: null,
        })

        await button(wrapper)!.trigger('click')
        await flushPromises()

        expect(wrapper.get('output').text()).toBe('Ce CV a été modifié.')
        expect((wrapper.get('#job-title').element as HTMLInputElement).value).toBe(
          'Intitulé posé par un autre',
        )
        vi.mocked(cvApi.confirmMasterCv).mockResolvedValue({
          confirmed_at: new Date().toISOString(),
        })
        await button(wrapper)!.trigger('click')
        await flushPromises()
        expect(cvApi.confirmMasterCv).toHaveBeenLastCalledWith('c1', '2027-01-07T10:00:00Z')
      })

      it('garde ce qui a été saisi entre le clic et la réponse', async () => {
        let refuse: () => void = () => undefined
        vi.mocked(cvApi.confirmMasterCv).mockImplementation(
          () =>
            new Promise((_resolve, reject) => {
              refuse = () => reject(conflict)
            }),
        )
        const wrapper = await mountPage()
        await flushPromises()

        await button(wrapper)!.trigger('click')
        await wrapper.get('#job-title').setValue('Saisi pendant l’attente')
        refuse()
        await flushPromises()

        expect((wrapper.get('#job-title').element as HTMLInputElement).value).toBe(
          'Saisi pendant l’attente',
        )
        expect(wrapper.get('output').text()).toBe('Ce CV a été modifié.')
      })
    })

    it('affiche l’erreur du serveur', async () => {
      vi.mocked(cvApi.confirmMasterCv).mockRejectedValue(
        new ApiError('NETWORK_ERROR', 0, 'Serveur injoignable.'),
      )
      const wrapper = await mountPage()
      await flushPromises()

      await button(wrapper)!.trigger('click')
      await flushPromises()

      expect(wrapper.get('output').classes()).toContain('message--error')
    })
  })

  describe('aperçu', () => {
    /** Clicks the preview button and waits for what it triggers. */
    async function preview(wrapper: Awaited<ReturnType<typeof mountPage>>) {
      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Prévisualiser'))!
        .trigger('click')
      await flushPromises()
    }

    it('montre le CV en grand avec les modifications en cours, sans l’enregistrer', async () => {
      vi.mocked(cvApi.previewMasterCvDraft).mockResolvedValue('<p>rendu</p>')
      const wrapper = await mountPage()
      await flushPromises()

      await wrapper.get('#job-title').setValue('Architecte')
      await preview(wrapper)

      expect(cvApi.previewMasterCvDraft).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ job_title: 'Architecte' }),
      )
      expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
      expect(wrapper.get('dialog.cv-dialog').attributes('open')).toBeDefined()
      expect(wrapper.get('dialog.cv-dialog iframe').attributes('srcdoc')).toBe('<p>rendu</p>')
    })

    it('ne demande pas d’aperçu tant qu’un champ obligatoire est vide', async () => {
      vi.mocked(cvApi.getMasterCv).mockResolvedValue({
        content: {
          ...structuredClone(CONTENT),
          experiences: [
            {
              kind: 'mission',
              company: '',
              title: 'Tech lead',
              start_date: '2024-01-01',
              end_date: null,
              description: '',
              skills: [],
            },
          ],
        },
        updated_at: '2027-01-05T10:00:00Z',
        confirmed_at: null,
      })
      const wrapper = await mountPage()
      await flushPromises()

      await preview(wrapper)

      expect(cvApi.previewMasterCvDraft).not.toHaveBeenCalled()
      expect(wrapper.get('dialog.cv-dialog').attributes('open')).toBeUndefined()
    })

    it('affiche l’erreur du serveur et n’ouvre rien', async () => {
      vi.mocked(cvApi.previewMasterCvDraft).mockRejectedValue(
        new ApiError('CV_SECTOR_UNKNOWN', 400, 'Secteur inconnu.'),
      )
      const wrapper = await mountPage()
      await flushPromises()

      await preview(wrapper)

      expect(wrapper.get('output').text()).toBe('Secteur inconnu.')
      expect(wrapper.get('dialog.cv-dialog').attributes('open')).toBeUndefined()
    })
  })

  it('affiche l’erreur de chargement et ne propose pas d’enregistrer', async () => {
    vi.mocked(cvApi.getMasterCv).mockRejectedValue(
      new ApiError('CONSULTANT_NOT_FOUND', 404, 'Consultant introuvable.'),
    )
    const wrapper = await mountPage()
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Consultant introuvable.')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('affiche l’erreur d’enregistrement', async () => {
    vi.mocked(cvApi.saveMasterCv).mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 400, 'CV invalide.'),
    )
    const wrapper = await mountPage()
    await flushPromises()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('CV invalide.')
  })

  it('demande confirmation avant de quitter avec des modifications non enregistrées', async () => {
    const wrapper = await mountPage()
    await flushPromises()
    await wrapper.get('#job-title').setValue('Architecte')

    const navigation = leave()
    await flushPromises()
    const dialog = wrapper.get('dialog[aria-labelledby]')
    expect(dialog.attributes('open')).toBeDefined()
    expect(dialog.text()).toContain('Quitter sans enregistrer ?')
    await dialog
      .findAll('button')
      .find((b) => b.text() === 'Rester ici')!
      .trigger('click')
    await navigation

    expect(router.currentRoute.value.name).toBe(RouteName.MyCv)
    expect(wrapper.get('dialog[aria-labelledby]').attributes('open')).toBeUndefined()
    expect((wrapper.get('#job-title').element as HTMLInputElement).value).toBe('Architecte')
  })

  it('quitte sans enregistrer quand on le confirme', async () => {
    const wrapper = await mountPage()
    await flushPromises()
    await wrapper.get('#job-title').setValue('Architecte')

    const navigation = leave()
    await flushPromises()
    await wrapper
      .get('dialog[aria-labelledby]')
      .findAll('button')
      .find((b) => b.text() === 'Ne pas enregistrer')!
      .trigger('click')
    await navigation

    expect(router.currentRoute.value.name).toBe(RouteName.MyTraining)
    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
  })

  it('enregistre puis quitte, ou reste si l’enregistrement est refusé', async () => {
    const wrapper = await mountPage()
    await flushPromises()
    await wrapper.get('#job-title').setValue('Architecte')
    /** Leaves the page, choosing to save first. */
    const saveAndLeave = async () => {
      const navigation = leave()
      await flushPromises()
      await wrapper
        .get('dialog[aria-labelledby]')
        .findAll('button')
        .find((b) => b.text() === 'Enregistrer et quitter')!
        .trigger('click')
      await navigation
    }

    vi.mocked(cvApi.saveMasterCv).mockRejectedValueOnce(
      new ApiError('VALIDATION_ERROR', 400, 'CV invalide.'),
    )
    await saveAndLeave()
    expect(router.currentRoute.value.name).toBe(RouteName.MyCv)
    expect(wrapper.get('output').text()).toBe('CV invalide.')

    vi.mocked(cvApi.saveMasterCv).mockImplementationOnce(async (_id, content) => ({
      content: JSON.parse(JSON.stringify(content)) as CvContent,
      updated_at: '2027-01-06T10:00:00Z',
      confirmed_at: null,
    }))
    await saveAndLeave()
    expect(router.currentRoute.value.name).toBe(RouteName.MyTraining)
  })

  it('garde la question ouverte pendant l’enregistrement', async () => {
    const wrapper = await mountPage()
    await flushPromises()
    await wrapper.get('#job-title').setValue('Architecte')
    let refuse: (error: Error) => void = () => {}
    vi.mocked(cvApi.saveMasterCv).mockImplementationOnce(
      () => new Promise((_resolve, reject) => (refuse = reject)),
    )
    const navigation = leave()
    await flushPromises()
    const dialog = wrapper.get('dialog[aria-labelledby]')
    const button = dialog.findAll('button').find((b) => b.text() === 'Enregistrer et quitter')!
    await button.trigger('click')
    expect(dialog.attributes('open')).toBeDefined()
    expect(button.attributes('disabled')).toBeDefined()

    refuse(new ApiError('VALIDATION_ERROR', 400, 'CV invalide.'))
    await navigation
    await flushPromises()
    expect(dialog.attributes('open')).toBeUndefined()
  })

  it('ne demande rien sans modification, ni une fois le CV enregistré', async () => {
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) => ({
      // A copy, as the server sends back (structuredClone refuses Vue proxies).
      content: JSON.parse(JSON.stringify(content)) as CvContent,
      updated_at: '2027-01-06T10:00:00Z',
      confirmed_at: null,
    }))
    const wrapper = await mountPage()
    await flushPromises()
    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(false)

    await wrapper.get('#job-title').setValue('Architecte')
    const pending = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(pending)
    expect(pending.defaultPrevented).toBe(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    await leave()

    expect(router.currentRoute.value.name).toBe(RouteName.MyTraining)
  })

  it('ne retient pas l’utilisateur que la session renvoie à la connexion', async () => {
    const wrapper = await mountPage()
    await flushPromises()
    await wrapper.get('#job-title').setValue('Architecte')

    useSessionStore().user = null
    await router.push({ name: RouteName.Login })

    expect(router.currentRoute.value.name).toBe(RouteName.Login)
  })
})
