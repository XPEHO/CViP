/** Application router (HTML5 history, each view is a route named by `RouteName`) and its access guard. */
import { createRouter, createWebHistory } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import NotFoundView from '../views/NotFoundView.vue'
import { canOpen, homeOf } from './home'
import { RouteName } from './route-name'
import { reloadOnStaleChunk } from './stale-chunk'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // Never displayed: the guard below sends the user to the home page of their role.
    { path: '/', name: RouteName.Home, component: { render: () => null } },
    {
      path: '/connexion',
      name: RouteName.Login,
      component: () => import('../views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/mot-de-passe',
      name: RouteName.ChangePassword,
      component: () => import('../views/ChangePasswordView.vue'),
    },
    {
      path: '/mon-cv',
      name: RouteName.MyCv,
      component: () => import('../views/MyCvView.vue'),
      meta: { access: 'ownCv' },
    },
    {
      path: '/mon-cv/parcours',
      name: RouteName.MyCareer,
      component: () => import('../views/MyCareerView.vue'),
      meta: { access: 'ownCv' },
    },
    {
      path: '/mon-cv/profil',
      name: RouteName.MyProfile,
      component: () => import('../views/MyProfileView.vue'),
      meta: { access: 'ownCv' },
    },
    {
      path: '/mon-cv/formations',
      name: RouteName.MyTraining,
      component: () => import('../views/MyTrainingView.vue'),
      meta: { access: 'ownCv' },
    },
    {
      path: '/mon-cv/competences',
      name: RouteName.MySkills,
      component: () => import('../views/MySkillsView.vue'),
      meta: { access: 'ownCv' },
    },
    {
      path: '/mon-cv/partages',
      name: RouteName.MyShares,
      component: () => import('../views/MySharesView.vue'),
      meta: { access: 'ownCv' },
    },
    {
      // The missions are described in the career: the addresses already sent still lead there.
      path: '/mes-missions/:id?',
      redirect: '/mon-cv/parcours',
    },
    {
      path: '/missions',
      name: RouteName.Missions,
      component: () => import('../views/MissionsView.vue'),
      meta: { access: 'readMissions' },
    },
    {
      path: '/consultants',
      name: RouteName.Consultants,
      component: () => import('../views/ConsultantsView.vue'),
      meta: { access: 'readAllCvs' },
    },
    {
      path: '/consultants/:id',
      name: RouteName.ConsultantVersions,
      component: () => import('../views/ConsultantVersionsView.vue'),
      meta: { access: 'readAllCvs', section: RouteName.Consultants },
      props: true,
    },
    {
      path: '/versions/:id',
      name: RouteName.Version,
      component: () => import('../views/VersionView.vue'),
      meta: { access: 'readAllCvs', section: RouteName.Consultants, wide: true },
      props: true,
    },
    {
      path: '/partages',
      name: RouteName.Shares,
      component: () => import('../views/SharesView.vue'),
      meta: { access: 'writeVersions' },
    },
    {
      path: '/clients',
      name: RouteName.Clients,
      component: () => import('../views/ClientsView.vue'),
      meta: { access: 'manageClients' },
    },
    {
      path: '/clients/:id',
      name: RouteName.Client,
      component: () => import('../views/ClientsView.vue'),
      meta: { access: 'manageClients', section: RouteName.Clients, keepInstance: true },
      props: true,
    },
    {
      path: '/projets',
      name: RouteName.Projects,
      component: () => import('../views/ClientsView.vue'),
      meta: { access: 'manageProjects', section: RouteName.Clients },
    },
    {
      path: '/projets/:id',
      name: RouteName.Project,
      component: () => import('../views/ProjectView.vue'),
      meta: { access: 'manageProjects', section: RouteName.Clients },
      props: true,
    },
    {
      path: '/comptes',
      name: RouteName.Accounts,
      component: () => import('../views/AccountsView.vue'),
      meta: { access: 'manageAccounts' },
    },
    {
      path: '/comptes/droits',
      name: RouteName.Rights,
      component: () => import('../views/RightsView.vue'),
      meta: { access: 'manageAccounts', section: RouteName.Accounts },
    },
    {
      path: '/referentiels',
      name: RouteName.Referentials,
      meta: { access: 'writeReferentials', section: RouteName.Referentials },
      redirect: { name: RouteName.SkillsReferential },
      // The children inherit the access rule and the section of the page.
      children: [
        {
          path: 'competences',
          name: RouteName.SkillsReferential,
          component: () => import('../views/SkillsReferentialView.vue'),
        },
        {
          path: 'categories',
          name: RouteName.SkillCategoriesReferential,
          component: () => import('../views/SkillCategoriesReferentialView.vue'),
        },
        {
          path: 'niveaux',
          name: RouteName.SkillLevelsReferential,
          component: () => import('../views/SkillLevelsReferentialView.vue'),
        },
        {
          path: 'certifications',
          name: RouteName.CertificationsReferential,
          component: () => import('../views/CertificationsReferentialView.vue'),
        },
        {
          path: 'secteurs',
          name: RouteName.SectorsReferential,
          component: () => import('../views/SectorsReferentialView.vue'),
        },
      ],
    },
    {
      path: '/reglages',
      name: RouteName.Settings,
      component: () => import('../views/SettingsView.vue'),
      meta: { access: 'manageSettings' },
    },
    // Must stay last: catches any address that matches no other route.
    {
      path: '/:pathMatch(.*)*',
      name: RouteName.NotFound,
      component: NotFoundView,
      meta: { public: true },
    },
  ],
})

// The server checks every request; this guard only avoids showing screens the user cannot use.
router.beforeEach(async (to) => {
  const session = useSessionStore()
  await session.restore()
  if (to.meta.public) return true
  if (!session.user) return { name: RouteName.Login, query: { suite: to.fullPath } }
  if (session.user.must_change_password && to.name !== RouteName.ChangePassword) {
    return { name: RouteName.ChangePassword }
  }
  if (to.name === RouteName.Home) return homeOf(session.user)
  if (!canOpen(session.user, to.meta.access)) return homeOf(session.user)
  return true
})

reloadOnStaleChunk(router)

export default router
