/** Entries of the main navigation: their labels, icons and groups, and the one a page belongs to. */
import type { Component } from 'vue'
import {
  Building2,
  CalendarRange,
  Eye,
  FileUser,
  GraduationCap,
  House,
  Library,
  Route,
  Send,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  UserRound,
  Users,
} from '@lucide/vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { RouteName } from './route-name'

declare module 'vue-router' {
  /** Place of a route in the navigation. */
  interface RouteMeta {
    /** Navigation entry this page belongs to, for a page that is not an entry itself (a record). */
    section?: RouteName
    /** Whether the page goes from one record to another without starting over (a list beside its sheet). */
    keepInstance?: boolean
    /** Whether the page needs the whole width: the side bar opens folded on it. */
    wide?: boolean
  }
}

/** Entry of the main navigation. */
export interface NavigationEntry {
  name: RouteName
  label: string
  /** Shorter label for the bottom bar of a phone; the label when absent. */
  short?: string
  icon: Component
}

/** Entries under a common heading. */
export interface NavigationGroup {
  /** Heading of the group; none when it needs no introduction. */
  title: string | null
  entries: NavigationEntry[]
}

/** Group as declared: `area` headings only help a user whose menu covers several areas. */
interface DeclaredGroup extends NavigationGroup {
  area: boolean
}

/** Every group of the navigation, in order. */
const GROUPS: DeclaredGroup[] = [
  {
    title: null,
    area: false,
    entries: [{ name: RouteName.Home, label: 'Accueil', icon: House }],
  },
  {
    title: null,
    area: false,
    entries: [{ name: RouteName.MyCv, label: 'Mon CV', icon: FileUser }],
  },
  {
    title: 'Compléter mon CV',
    area: false,
    entries: [
      { name: RouteName.MyCareer, label: 'Parcours', icon: Route },
      { name: RouteName.MySkills, label: 'Compétences', icon: Sparkles },
      {
        name: RouteName.MyTraining,
        label: 'Formations et langues',
        short: 'Formations',
        icon: GraduationCap,
      },
      { name: RouteName.MyProfile, label: 'Profil', icon: UserRound },
    ],
  },
  {
    title: 'Suivi',
    area: false,
    entries: [
      { name: RouteName.MyShares, label: 'Qui a reçu mon CV', short: 'Qui a reçu', icon: Eye },
    ],
  },
  {
    title: 'Commerce',
    area: true,
    entries: [
      { name: RouteName.Consultants, label: 'Consultants', icon: Users },
      { name: RouteName.Missions, label: 'Missions', icon: CalendarRange },
      { name: RouteName.Clients, label: 'Clients et projets', short: 'Clients', icon: Building2 },
      { name: RouteName.Shares, label: 'Partages', icon: Send },
    ],
  },
  {
    title: 'Administration',
    area: true,
    entries: [
      { name: RouteName.Accounts, label: 'Comptes', icon: UserCog },
      { name: RouteName.Referentials, label: 'Référentiels', icon: Library },
      { name: RouteName.Settings, label: 'Réglages', icon: SlidersHorizontal },
    ],
  },
]

/** From this number of entries, the areas of a menu get a heading. */
const HEADINGS_FROM = 5

/** Groups holding the entries the user may open; the headings of the areas are dropped from a short menu. */
export function navigationFor(mayOpen: (name: RouteName) => boolean): NavigationGroup[] {
  const groups = GROUPS.map((group) => ({
    ...group,
    entries: group.entries.filter(({ name }) => mayOpen(name)),
  })).filter(({ entries }) => entries.length > 0)
  const long = groups.flatMap(({ entries }) => entries).length >= HEADINGS_FROM
  const areas = groups.filter(({ area }) => area).length
  return groups.map(({ title, area, entries }) => ({
    title: area && !(long && areas > 1) ? null : title,
    entries,
  }))
}

/** Value of `aria-current` of an entry on a page: the page itself, or the section a record belongs to. */
export function currentOf(
  name: RouteName,
  route: Pick<RouteLocationNormalizedLoaded, 'name' | 'meta'>,
): 'page' | 'true' | undefined {
  if (route.name === name) return 'page'
  return route.meta.section === name ? 'true' : undefined
}
