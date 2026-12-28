import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth/auth.api'
import type { SessionUser } from '@/api/auth/auth.api'
import * as clientsApi from '@/api/clients/clients.api'
import { ApiError } from '@/api/core/api-error'
import * as cvApi from '@/api/cv/cv.api'
import * as missionsApi from '@/api/missions/missions.api'
import type { DeclaredMission } from '@/api/missions/missions.api'
import * as projectsApi from '@/api/projects/projects.api'
import type { Project, ProjectSummary } from '@/api/projects/projects.api'
import * as certificationsApi from '@/api/referentials/certifications.api'
import * as sectorsApi from '@/api/referentials/sectors.api'
import * as skillsApi from '@/api/referentials/skills.api'
import * as settingsApi from '@/api/settings/settings.api'
import * as sharesApi from '@/api/shares/shares.api'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import HomeView from './HomeView.vue'

vi.mock('@/api/clients/clients.api')
vi.mock('@/api/cv/cv.api')
vi.mock('@/api/missions/missions.api')
vi.mock('@/api/projects/projects.api')
vi.mock('@/api/shares/shares.api')
vi.mock('@/api/auth/auth.api', async (original) => ({
  ...(await original<typeof authApi>()),
  listAccounts: vi.fn<typeof authApi.listAccounts>(),
}))
vi.mock('@/api/referentials/certifications.api')
vi.mock('@/api/referentials/sectors.api')
vi.mock('@/api/referentials/skills.api')
vi.mock('@/api/settings/settings.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const DECLARED: DeclaredMission = {
  id: 'e1',
  consultant_id: 'k1',
  consultant_name: 'Camille Exemple',
  client_id: null,
  client_name: 'Client libre',
  project_name: 'Socle',
  role: 'Testeuse',
  start_on: '2026-09-01',
}

/** Title of the task of a declared mission at this client. */
const titleAt = (client: string) => `Camille Exemple a ajouté une mission en cours chez ${client}`

/** Project of the list. */
const project = (id: string, values: Partial<ProjectSummary> = {}) =>
  ({
    id,
    name: `Projet ${id}`,
    client_id: 'cl1',
    client_name: 'Banque Ouest',
    status: 'ongoing',
    ...values,
  }) as ProjectSummary

/** Mounts the home page of a commercial, or of the user given. */
async function mountPage(values: Partial<SessionUser> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'victor@example.org',
    name: null,
    roles: ['commercial'],
    consultant_id: null,
    must_change_password: false,
    capabilities: ['readMissions', 'manageProjects'],
    ...values,
  }
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: Object.values(RouteName).map((name) => ({
      path: name === RouteName.Home ? '/' : `/${name}/:id?`,
      name,
      component: stub,
    })),
  })
  await router.push('/')
  const wrapper = mount(HomeView, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  await flushPromises()
  /** Clicks the button with this accessible name. */
  const click = async (name: string) => {
    await wrapper
      .findAll('button')
      .find((button) => button.attributes('aria-label') === name)!
      .trigger('click')
    await flushPromises()
  }
  return { wrapper, router, click }
}

enableAutoUnmount(afterEach)

describe('HomeView, mission ajoutée par un consultant', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([])
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([])
    vi.mocked(sharesApi.listLockedLinks).mockResolvedValue([])
    vi.mocked(cvApi.listCurrentVersions).mockResolvedValue([])
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue({ consultants: [], missions: [] })
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([DECLARED])
    vi.mocked(clientsApi.listClientNames).mockResolvedValue([
      { id: 'cl1', name: 'Banque Ouest', cv_name: 'Banque Ouest' },
    ])
    vi.mocked(projectsApi.listAllProjects).mockResolvedValue([
      project('j2', { status: 'ended' }),
      project('j1'),
    ])
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('la crée avec un client et un projet nouveaux, sans quitter l’accueil', async () => {
    vi.mocked(missionsApi.createDeclaredMission).mockResolvedValue({ id: 'j9' } as Project)
    const { wrapper, router, click } = await mountPage()

    await click(`Créer la mission : ${titleAt('Client libre')}`)
    expect(wrapper.text()).toContain('Ce client sera créé avec ce seul nom')
    expect(wrapper.get<HTMLInputElement>('#declared-project-name').element.value).toBe('Socle')
    await wrapper.get('#declared-mission-form').trigger('submit')
    await flushPromises()

    expect(missionsApi.createDeclaredMission).toHaveBeenCalledWith('e1', {
      client_id: null,
      project_id: null,
      project_name: 'Socle',
      role: 'Testeuse',
      occupancy: 100,
      start_on: '2026-09-01',
      planned_end_on: null,
    })
    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(useToast().current.value?.text).toBe('Mission créée et reliée au CV du consultant')
  })

  it('propose le client connu et son projet en cours, les terminés en dernier', async () => {
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([
      { ...DECLARED, client_name: 'banque ouest', project_name: null },
    ])
    const { wrapper, click } = await mountPage()

    await click(`Créer la mission : ${titleAt('banque ouest')}`)

    expect(wrapper.get<HTMLSelectElement>('#declared-client').element.value).toBe('cl1')
    expect(wrapper.get<HTMLSelectElement>('#declared-project').element.value).toBe('j1')
    expect(wrapper.findAll('#declared-project option').map((o) => o.text())).toEqual([
      'Projet j1',
      'Projet j2 (terminé)',
      'Nouveau projet',
    ])
    expect(wrapper.text()).not.toContain('Nouveau client')
  })

  it('l’ignore, avec de quoi annuler', async () => {
    vi.mocked(missionsApi.listDeclaredMissions)
      .mockResolvedValueOnce([DECLARED])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([DECLARED])
    const { wrapper, click } = await mountPage()

    await click(`Ignorer : ${titleAt('Client libre')}`)

    expect(missionsApi.dismissDeclaredMission).toHaveBeenCalledWith('e1', true)
    expect(wrapper.text()).not.toContain(titleAt('Client libre'))
    await useToast().current.value?.undo?.()
    await flushPromises()
    expect(missionsApi.dismissDeclaredMission).toHaveBeenLastCalledWith('e1', false)
    expect(wrapper.text()).toContain(titleAt('Client libre'))
  })

  it('relit la liste quand la mission a été traitée ailleurs', async () => {
    vi.mocked(missionsApi.listDeclaredMissions)
      .mockResolvedValueOnce([DECLARED])
      .mockResolvedValueOnce([])
    vi.mocked(missionsApi.createDeclaredMission).mockRejectedValue(
      new ApiError('MISSION_NOT_FOUND', 404, 'Mission introuvable'),
    )
    const { wrapper, click } = await mountPage()

    await click(`Créer la mission : ${titleAt('Client libre')}`)
    await wrapper.get('#declared-mission-form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('#declared-mission-form').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(titleAt('Client libre'))
    expect(wrapper.find('.message--error').exists()).toBe(true)
  })
})

/** Instant some days from now. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()
const day = (days: number) => inDays(days).slice(0, 10)

const camille = { id: 'me', first_name: 'Camille', last_name: 'Exemple' }
const version = { id: 'v1', name: 'AO fictif', status: 'sent' as const }

const request = {
  id: 'r1',
  name: 'Dana Demande',
  email: 'dana@example.com',
  company: 'Banque Ouest',
  created_at: inDays(0),
  asked_from: 'Alex Lecteur',
  shared_by: null,
  share: { id: 's1', expires_at: inDays(20), ended: false },
  version,
  consultant: camille,
} as sharesApi.AccessRequest

const closing = {
  id: 's1',
  expires_at: inDays(5),
  allow_download: false,
  revoked_at: null,
  created_at: inDays(-5),
  recipients: [{ id: 'a1', name: 'Alex Lecteur', revoked_at: null, views: 0, downloads: 0 }],
  version,
  consultant: camille,
  client: { id: 'cl1', name: 'Banque Ouest' },
} as unknown as sharesApi.ListedShare

const overview = {
  consultants: [
    { id: 'c1', name: 'Inès Modèle', job_title: 'Testeuse' },
    { id: 'c2', name: 'Hugo Démo', job_title: null },
  ],
  missions: [
    {
      id: 'm1',
      consultant_id: 'c1',
      project_id: 'p1',
      project_name: 'Portail',
      client_id: 'cl1',
      client_name: 'Banque Ouest',
      role: 'Testeuse',
      start_on: day(-100),
      planned_end_on: day(20),
      actual_end_on: null,
      status: 'ongoing' as const,
    },
  ],
}

/** Mission of the own CV, entered by a commercial and not described. */
const experience = (values: Record<string, unknown> = {}) => ({
  kind: 'mission' as const,
  company: 'Banque Ouest',
  title: 'Testeuse',
  start_date: day(-200),
  end_date: null,
  description: '',
  skills: ['Kafka'],
  ...values,
})

const linked = {
  id: 'm9',
  linked: true,
  client_id: 'cl1',
  client_name: 'Banque Ouest',
  project_name: 'Portail',
  team_context: null,
  owner_name: null,
  kept_apart_from: [],
  twin_id: null,
}

/** Own CV holding these experiences, last saved long ago. */
const cvOf = (experiences: unknown[]) =>
  ({
    updated_at: inDays(-400),
    confirmed_at: null,
    content: {
      first_name: 'Camille',
      last_name: 'Exemple',
      job_title: 'Testeuse',
      summary: '',
      ai_expertise: '',
      skills: [],
      languages: [],
      education: [],
      certifications: [],
      experiences,
      sectors: [],
      interests: '',
    },
  }) as unknown as cvApi.MasterCv

/** Button of the task whose answer starts with these words. */
const answer = (wrapper: Awaited<ReturnType<typeof mountPage>>['wrapper'], label: string) =>
  wrapper.findAll('button').find((b) => b.attributes('aria-label')?.startsWith(`${label} : `))!

describe('HomeView, réponses aux tâches', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    useToast().dismiss()
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([])
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([])
    vi.mocked(sharesApi.listLockedLinks).mockResolvedValue([])
    vi.mocked(cvApi.listCurrentVersions).mockResolvedValue([])
    vi.mocked(cvApi.listConsultants).mockResolvedValue([])
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue({ consultants: [], missions: [] })
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([])
    vi.mocked(authApi.listAccounts).mockResolvedValue([])
    vi.mocked(skillsApi.listSkillsToReview).mockResolvedValue([])
    vi.mocked(skillsApi.skillsAdmin.list).mockResolvedValue([])
    vi.mocked(certificationsApi.certificationsAdmin.list).mockResolvedValue([])
    vi.mocked(sectorsApi.sectorsAdmin.list).mockResolvedValue([])
    vi.mocked(settingsApi.getSettings).mockResolvedValue({
      stale_after_days: 180,
    } as settingsApi.Settings)
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  const commercial: Partial<SessionUser> = {
    capabilities: ['readAllCvs', 'writeVersions', 'readMissions', 'manageProjects'],
  }

  /** Home of a commercial with one of each thing waiting. */
  function waiting() {
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([request])
    vi.mocked(sharesApi.listAllShares).mockResolvedValue([closing])
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue(overview)
    vi.mocked(cvApi.listCurrentVersions).mockResolvedValue([
      { id: 'v2', name: 'Data', status: 'draft', gaps: 2, client: null, consultant: camille },
    ] as unknown as cvApi.OwnedVersion[])
    return mountPage(commercial)
  }

  it.each([
    ['Voir le partage', `/${RouteName.Version}/v1`],
    ['Voir les missions', `/${RouteName.Missions}`],
    ['Voir les écarts', `/${RouteName.Version}/v2?faire=ecarts`],
  ])('« %s » mène à sa page', async (label, address) => {
    const { wrapper, router } = await waiting()

    await answer(wrapper, label).trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(address)
  })

  it.each([
    ['Donner l’accès', 'Dana Demande'],
    ['Refuser', 'Dana Demande'],
    ['Prolonger', 'AO fictif'],
  ])('« %s » ouvre sa fenêtre sur l’accueil', async (label, words) => {
    const { wrapper } = await waiting()

    await answer(wrapper, label).trigger('click')
    await flushPromises()

    expect(wrapper.get('dialog[open]').text()).toContain(words)
  })

  it('met une tâche de côté jusqu’à demain, et la rend sur « Annuler »', async () => {
    const { wrapper } = await waiting()
    const count = () => wrapper.findAll('.home__list > li').length
    const before = count()

    await answer(wrapper, 'Me le rappeler demain').trigger('click')
    await flushPromises()
    expect(count()).toBe(before - 1)

    useToast().current.value?.undo?.()
    await flushPromises()
    expect(count()).toBe(before)
  })

  it('montre vingt tâches, puis la suite avec le focus sur sa première réponse', async () => {
    vi.mocked(cvApi.listCurrentVersions).mockResolvedValue(
      Array.from({ length: 25 }, (_, n) => ({
        id: `v${n}`,
        name: `Version ${n}`,
        status: 'draft',
        gaps: 1,
        client: null,
        consultant: camille,
      })) as unknown as cvApi.OwnedVersion[],
    )
    const { wrapper } = await mountPage(commercial)
    expect(wrapper.findAll('.home__list > li')).toHaveLength(20)

    await wrapper.get('.home__more').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.home__list > li')).toHaveLength(25)
    expect(document.activeElement?.getAttribute('aria-label')).toContain('Voir les écarts')
  })

  it('signale ce qui n’a pas pu être lu, et relit', async () => {
    vi.mocked(missionsApi.getMissionOverview).mockRejectedValueOnce(new Error('panne'))
    const { wrapper } = await mountPage(commercial)
    expect(wrapper.get('[role="alert"]').text()).toContain('n’a pas pu être lue')

    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Tout est traité.')
  })

  it('mène le manager aux missions, à la fiche, et montre un CV ancien', async () => {
    vi.mocked(missionsApi.getMissionOverview).mockResolvedValue(overview)
    vi.mocked(cvApi.listConsultants).mockResolvedValue([
      { id: 'c3', first_name: 'Paul', last_name: 'Ancien', cv_updated_at: inDays(-400) },
    ] as cvApi.ConsultantSummary[])
    vi.mocked(cvApi.previewMasterCv).mockResolvedValue('<p>CV</p>')
    const { wrapper, router } = await mountPage({
      roles: ['manager'],
      capabilities: ['readAllCvs', 'readMissions'],
    })

    await wrapper
      .findAll('button')
      .find((b) => b.attributes('aria-label')?.startsWith('Voir le CV : '))!
      .trigger('click')
    await flushPromises()
    expect(cvApi.previewMasterCv).toHaveBeenCalledWith('c3')

    await answer(wrapper, 'Ouvrir la fiche').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(`/${RouteName.ConsultantVersions}/c1`)
  })

  it.each([
    ['Vérifier', `/${RouteName.SkillsReferential}?faire=verifier&cible=k1`],
    ['Fusionner', `/${RouteName.SkillsReferential}?faire=fusionner&cible=k1`],
    ['Classer', `/${RouteName.SkillsReferential}?faire=classer`],
    ['Réinitialiser le mot de passe', `/${RouteName.Accounts}?faire=reinitialiser&cible=u9`],
    ['Voir le partage', `/${RouteName.Version}/v1`],
  ])('« %s » mène l’administrateur à sa page', async (label, address) => {
    vi.mocked(skillsApi.listSkillsToReview).mockResolvedValue([
      { id: 'k1', name: 'Zig', author_name: null, author_consultant_id: null },
    ])
    vi.mocked(skillsApi.skillsAdmin.list).mockResolvedValue([
      { id: 'k2', name: 'Nim', active: true, merged_into_id: null, category_id: null },
    ] as skillsApi.Skill[])
    vi.mocked(authApi.listAccounts).mockResolvedValue([
      {
        id: 'u9',
        email: 'ferme@example.org',
        first_name: 'Hugo',
        last_name: 'Démo',
        roles: ['consultant'],
        consultant_id: null,
        active: true,
        manageable: true,
        must_change_password: true,
        temporary_password_expires_at: inDays(-2),
        created_at: inDays(-20),
      },
    ] as authApi.Account[])
    vi.mocked(sharesApi.listLockedLinks).mockResolvedValue([
      {
        recipient_id: 'a1',
        recipient_name: 'Alex Lecteur',
        client: null,
        locked_at: inDays(0),
        version,
        consultant: camille,
      },
    ])
    const { wrapper, router } = await mountPage({
      roles: ['admin'],
      capabilities: ['writeReferentials', 'manageAccounts'],
    })

    await answer(wrapper, label).trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(address)
  })

  const consultant: Partial<SessionUser> = {
    roles: ['consultant'],
    consultant_id: 'me',
    capabilities: [],
  }

  it.each([
    ['Compléter', `/${RouteName.MyCareer}?experience=0`],
    ['Ajouter', `/${RouteName.MySkills}`],
    ['Relire mon CV', `/${RouteName.MyCv}`],
  ])('« %s » mène le consultant à sa page', async (label, address) => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(cvOf([experience()]))
    const { wrapper, router } = await mountPage(consultant)

    await answer(wrapper, label).trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(address)
  })

  it('confirme le CV du consultant depuis l’accueil', async () => {
    const cv = cvOf([])
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(cv)
    const { wrapper } = await mountPage(consultant)

    await answer(wrapper, 'Mon CV est à jour').trigger('click')
    await flushPromises()

    expect(cvApi.confirmMasterCv).toHaveBeenCalledWith('me', cv.updated_at)
    expect(useToast().current.value?.text).toContain('Merci.')
  })

  /** Home of a consultant whose mission is on the CV twice. */
  function twice() {
    const own = { ...linked, id: null, linked: false, twin_id: 'm9' }
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(
      cvOf([
        experience({ mission: linked }),
        experience({ mission: own, description: 'Recette.' }),
      ]),
    )
    return mountPage(consultant)
  }

  it('réunit les deux missions après confirmation', async () => {
    const { wrapper } = await twice()

    await answer(wrapper, 'Réunir').trigger('click')
    await flushPromises()
    await wrapper.get('dialog[open] .btn--primary').trigger('click')
    await flushPromises()

    expect(vi.mocked(cvApi.saveMasterCv).mock.calls[0]![1].experiences).toHaveLength(1)
    expect(useToast().current.value?.text).toBe('Missions réunies')
  })

  it('garde les deux missions', async () => {
    const { wrapper } = await twice()

    await answer(wrapper, 'Garder les deux').trigger('click')
    await flushPromises()

    expect(vi.mocked(cvApi.saveMasterCv).mock.calls[0]![1].experiences).toHaveLength(2)
    expect(useToast().current.value?.text).toBe('Les deux missions restent sur votre CV')
  })
})
