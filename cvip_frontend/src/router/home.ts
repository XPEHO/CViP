/** Access of the screens: home page of a user and whether a user may open a route, from the rights sent by the server. */
import type { RouteLocationRaw } from 'vue-router'
import type { Capability, SessionUser } from '@/api/auth/auth.api'
import { RouteName } from './route-name'

declare module 'vue-router' {
  /** Access rules of a route. */
  interface RouteMeta {
    /** Open without a session (login page). */
    public?: boolean
    /** Right needed to open the screen; any signed-in user when absent. */
    access?: ScreenAccess
  }
}

/** Who may open a screen: the holders of a right, or `ownCv` for a user who has a CV (consultant). */
export type ScreenAccess = Capability | 'ownCv'

/** Whether the user may open a screen of this access; any signed-in user when there is none. */
export function canOpen(user: SessionUser, access: ScreenAccess | undefined): boolean {
  if (!access) return true
  if (access === 'ownCv') return user.consultant_id !== null
  return user.capabilities.includes(access)
}

/** First screen of a user: the password change if required, else the home page. */
export function homeOf(user: SessionUser): RouteLocationRaw {
  return { name: user.must_change_password ? RouteName.ChangePassword : RouteName.Home }
}
