/** What « Créer » offers to the signed-in user, in the side bar, the search and at the head of the home page. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, UserPlus } from '@lucide/vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'

/** Number of times a new version was asked for from anywhere: the application shell opens the window. */
export const versionAsked = ref(0)

/** Entry of « Créer » ; `key` tells it apart. */
export interface CreateAction extends MenuAction {
  key: string
}

/** Entries of « Créer » that the rights of the user allow. */
export function useCreateActions() {
  const session = useSessionStore()
  const router = useRouter()

  /** Goes to a page, which opens what `faire` names. */
  const go = (name: RouteName, faire: string) => () => router.push({ name, query: { faire } })

  return computed<CreateAction[]>(() => {
    const user = session.user
    if (!user || user.must_change_password) return []
    const own = user.consultant_id !== null
    const actions: (CreateAction & { allowed: boolean })[] = [
      {
        key: 'version',
        label: 'Nouvelle version de CV',
        icon: Plus,
        allowed: session.can('writeVersions'),
        run: () => {
          versionAsked.value += 1
        },
      },
      {
        key: 'client',
        label: 'Nouveau client',
        icon: Plus,
        allowed: session.can('manageClients'),
        run: go(RouteName.Clients, 'client'),
      },
      {
        key: 'project',
        label: 'Nouveau projet',
        icon: Plus,
        allowed: session.can('manageProjects'),
        run: go(RouteName.Clients, 'projet'),
      },
      {
        key: 'assign',
        label: 'Affecter un consultant',
        icon: UserPlus,
        allowed: session.can('manageProjects') && session.can('readMissions'),
        run: go(RouteName.Missions, 'affecter'),
      },
      {
        key: 'account',
        label: 'Nouveau compte',
        icon: Plus,
        allowed: session.can('manageAccounts'),
        run: go(RouteName.Accounts, 'nouveau'),
      },
      {
        key: 'skill',
        label: 'Nouvelle compétence',
        icon: Plus,
        allowed: session.can('writeReferentials'),
        run: go(RouteName.SkillsReferential, 'nouveau'),
      },
      {
        key: 'experience',
        label: 'Ajouter une expérience',
        icon: Plus,
        allowed: own,
        run: go(RouteName.MyCareer, 'ajouter'),
      },
      {
        key: 'own-skill',
        label: 'Ajouter une compétence',
        icon: Plus,
        allowed: own,
        run: go(RouteName.MySkills, 'ajouter'),
      },
      {
        key: 'certification',
        label: 'Ajouter une certification',
        icon: Plus,
        allowed: own,
        run: go(RouteName.MyTraining, 'certification'),
      },
    ]
    return actions
      .filter(({ allowed }) => allowed)
      .map(({ key, label, icon, run }) => ({ key, label, icon, run }))
  })
}
