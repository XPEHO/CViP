import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Capability, SessionUser } from './api/auth/auth.api'
import * as missionsApi from './api/missions/missions.api'
import * as sharesApi from './api/shares/shares.api'
import App from './App.vue'
import { RouteName } from './router/route-name'
import { useSessionStore } from './stores/session'

vi.mock('./api/missions/missions.api')
vi.mock('./api/shares/shares.api')

/** Mounts the application on a minimal router, with the session store of the given state and rights. */
async function mountApp(
  signIn: boolean,
  capabilities: Capability[] = [],
  overrides: Partial<SessionUser> = {},
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: RouteName.Home, component: { template: '<p>vue</p>' } },
      { path: '/large', component: { template: '<p>large</p>' }, meta: { wide: true } },
      {
        path: '/mon-cv',
        name: RouteName.MyCv,
        component: { template: '<p>cv</p>' },
        meta: { access: 'ownCv' },
      },
      {
        path: '/mon-cv/profil',
        name: RouteName.MyProfile,
        component: { template: '<p>profil</p>' },
      },
      {
        path: '/mon-cv/parcours',
        name: RouteName.MyCareer,
        component: { template: '<p>compétences</p>' },
        meta: { access: 'ownCv' },
      },
      {
        path: '/mon-cv/competences',
        name: RouteName.MySkills,
        component: { template: '<p>compétences</p>' },
        meta: { access: 'ownCv' },
      },
      {
        path: '/mon-cv/formations',
        name: RouteName.MyTraining,
        component: { template: '<p>formations</p>' },
        meta: { access: 'ownCv' },
      },
      {
        path: '/consultants',
        name: RouteName.Consultants,
        component: { template: '<p>liste</p>' },
        meta: { access: 'readAllCvs' },
      },
      {
        path: '/partages',
        name: RouteName.Shares,
        component: { template: '<p>partages</p>' },
        meta: { access: 'writeVersions' },
      },
      {
        path: '/mon-cv/partages',
        name: RouteName.MyShares,
        component: { template: '<p>mes partages</p>' },
        meta: { access: 'ownCv' },
      },
      {
        path: '/clients',
        name: RouteName.Clients,
        component: { template: '<p>clients</p>' },
        meta: { access: 'manageClients' },
      },
      {
        path: '/projets',
        name: RouteName.Projects,
        component: { template: '<p>projets</p>' },
        meta: { access: 'manageProjects' },
      },
      {
        path: '/missions',
        name: RouteName.Missions,
        component: { template: '<p>missions</p>' },
        meta: { access: 'readMissions' },
      },
      {
        path: '/comptes',
        name: RouteName.Accounts,
        component: { template: '<p>comptes</p>' },
        meta: { access: 'manageAccounts' },
      },
      {
        path: '/referentiels',
        name: RouteName.Referentials,
        component: { template: '<p>référentiels</p>' },
        meta: { access: 'writeReferentials' },
      },
      {
        path: '/reglages',
        name: RouteName.Settings,
        component: { template: '<p>réglages</p>' },
        meta: { access: 'manageSettings' },
      },
      {
        path: '/mot-de-passe',
        name: RouteName.ChangePassword,
        component: { template: '<p>mdp</p>' },
      },
    ],
  })
  await router.push('/')
  await router.isReady()

  const pinia = createPinia()
  setActivePinia(pinia)
  if (signIn) {
    useSessionStore().user = {
      id: '1',
      email: 'camille@example.org',
      name: null,
      roles: ['consultant'],
      consultant_id: 'c1',
      must_change_password: false,
      capabilities,
      ...overrides,
    }
  }
  return mount(App, { global: { plugins: [router, pinia] } })
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

describe('App', () => {
  it('compte dans le menu les demandes d’accès à traiter, pour qui peut y répondre', async () => {
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([{}, {}] as never)

    const wrapper = await mountApp(true, ['readAllCvs', 'writeVersions'])
    await flushPromises()

    expect(wrapper.get('.sidebar a[href="/partages"]').text()).toContain('2 demandes d’accès')
    // Five entries of a consultant come first: « Tout » carries the number of the one it hides.
    expect(wrapper.get('.bottombar button').attributes('aria-label')).toBe(
      'Tout le menu, 2 demandes d’accès',
    )
  })

  it('compte les missions à créer, pour le commercial seulement', async () => {
    vi.mocked(missionsApi.listDeclaredMissions).mockResolvedValue([{}] as never)

    const manager = await mountApp(true, ['readMissions'])
    await flushPromises()
    expect(manager.get('.sidebar a[href="/missions"]').text()).toBe('Missions')
    expect(missionsApi.listDeclaredMissions).not.toHaveBeenCalled()

    const commercial = await mountApp(true, ['readMissions', 'manageProjects'])
    await flushPromises()
    expect(commercial.get('.sidebar a[href="/missions"]').text()).toContain('1 mission à créer')
  })

  it('ne lit pas les demandes d’accès pour un consultant', async () => {
    await mountApp(true)
    await flushPromises()

    expect(sharesApi.listAccessRequests).not.toHaveBeenCalled()
  })

  it('garde le menu sans compteur quand les demandes ne se lisent pas', async () => {
    vi.mocked(sharesApi.listAccessRequests).mockRejectedValue(new Error('panne'))

    const wrapper = await mountApp(true, ['writeVersions'])
    await flushPromises()

    expect(wrapper.find('.count').exists()).toBe(false)
  })

  it('affiche le lien d’évitement et la vue courante dans le repère main, sans barre latérale hors session', async () => {
    const wrapper = await mountApp(false)

    expect(wrapper.get('a.skip-link').attributes('href')).toBe('#contenu')
    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.get('main#contenu').text()).toBe('vue')
  })

  it('affiche la marque, la navigation du rôle et l’utilisateur connecté dans la barre latérale', async () => {
    const wrapper = await mountApp(true)

    const header = wrapper.get('header')
    expect(header.get('a').attributes('aria-label')).toBe('CViP, accueil')
    expect(header.get('a img').attributes('src')).toBe('/cvip-logo-dark.svg')
    // The mark stands for the name: no text repeats it.
    expect(header.get('a').text()).toBe('')
    const nav = header.get('nav').text()
    expect(nav).toContain('Mon CV')
    expect(nav).toContain('Compétences')
    expect(nav).toContain('Formations et langues')
    expect(nav).not.toContain('Missions')
    // The navigation follows the rights: a consultant sees neither the list nor the accounts.
    expect(nav).not.toContain('Consultants')
    expect(nav).not.toContain('Comptes')
    expect(nav).not.toContain('Clients')
    expect(nav).not.toContain('Projets')
    expect(nav).not.toContain('Référentiels')
    expect(header.text()).toContain('camille@example.org')
    expect(header.text()).toContain('Consultant')
    expect(wrapper.get('main#contenu').text()).toBe('vue')
  })

  it('préfère le nom de l’utilisateur à son adresse', async () => {
    const wrapper = await mountApp(true, [], { name: 'Camille Exemple' })
    expect(wrapper.get('header').text()).toContain('Camille Exemple')
    expect(wrapper.get('header').text()).not.toContain('camille@example.org')
  })

  it('le menu du compte change le mot de passe et déconnecte', async () => {
    const wrapper = await mountApp(true)
    await wrapper.get('header button[aria-haspopup=menu]').trigger('click')
    expect(wrapper.findAll('[role=menuitem]').map((item) => item.text())).toEqual([
      'Changer le mot de passe',
      'Se déconnecter',
    ])

    await wrapper.findAll('[role=menuitem]')[0]!.trigger('click')
    await flushPromises()
    expect(wrapper.get('dialog[open]').text()).toContain('Mot de passe actuel')
  })

  it('avec un mot de passe provisoire, seule la déconnexion est proposée', async () => {
    const wrapper = await mountApp(true, [], { must_change_password: true })
    expect(wrapper.find('nav').exists()).toBe(false)
    await wrapper.get('header button[aria-haspopup=menu]').trigger('click')
    expect(wrapper.findAll('[role=menuitem]').map((item) => item.text())).toEqual([
      'Se déconnecter',
    ])
  })

  it('le menu se replie, garde ses noms et s’en souvient', async () => {
    const wrapper = await mountApp(true)
    await wrapper.get('button[aria-label="Replier le menu"]').trigger('click')

    expect(wrapper.get('.shell').classes()).toContain('shell--folded')
    expect(wrapper.get('nav a[href="/mon-cv"]').text()).toBe('Mon CV')
    const again = await mountApp(true)
    expect(again.find('button[aria-label="Déplier le menu"]').exists()).toBe(true)
  })

  it('le menu s’ouvre replié sur une page large, sans changer le choix fait ailleurs', async () => {
    const wrapper = await mountApp(true)
    await wrapper.vm.$router.push('/large')
    expect(wrapper.get('.shell').classes()).toContain('shell--folded')

    await wrapper.get('button[aria-label="Déplier le menu"]').trigger('click')
    expect(wrapper.get('.shell').classes()).not.toContain('shell--folded')
    await wrapper.get('button[aria-label="Replier le menu"]').trigger('click')
    await wrapper.vm.$router.push('/')
    expect(wrapper.get('.shell').classes()).not.toContain('shell--folded')
  })

  it('la barre du téléphone passe par « Tout » quand la place manque', async () => {
    const consultant = await mountApp(true)
    expect(consultant.findAll('.bottombar__entry').map((entry) => entry.text())).toEqual([
      'Mon CV',
      'Parcours',
      'Compétences',
      'Formations',
      'Tout',
    ])

    const both = await mountApp(true, ['readAllCvs', 'manageClients'])
    const bar = both.findAll('.bottombar__entry')
    expect(bar).toHaveLength(5)
    expect(bar[4]!.classes()).not.toContain('bottombar__entry--current')
    await bar[4]!.trigger('click')
    expect(both.findAll('[role=menuitem]').map((item) => item.text())).toContain(
      'Clients et projets',
    )
  })

  it('ouvre une autre fiche de la même page sans rien garder de la première', async () => {
    const wrapper = await mountApp(true)
    const router = wrapper.vm.$router
    router.addRoute({ path: '/fiches/:id', component: { template: '<input>' } })
    await router.push('/fiches/a')
    await flushPromises()
    await wrapper.get('main input').setValue('saisie')
    await router.push('/fiches/a?onglet=1')
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('main input').element.value).toBe('saisie')
    await router.push('/fiches/b')
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('main input').element.value).toBe('')
  })

  it('montre l’entrée Référentiels à qui peut modifier les référentiels', async () => {
    const wrapper = await mountApp(true, ['writeReferentials'])

    const link = wrapper
      .get('nav')
      .findAll('a')
      .find((a) => a.text() === 'Référentiels')
    expect(link?.attributes('href')).toBe('/referentiels')
  })

  it('montre une seule entrée pour les clients et les projets', async () => {
    const wrapper = await mountApp(true, ['manageClients', 'manageProjects'])

    expect(wrapper.get('nav a[href="/clients"]').text()).toBe('Clients et projets')
    expect(wrapper.find('nav a[href="/projets"]').exists()).toBe(false)
  })
})
