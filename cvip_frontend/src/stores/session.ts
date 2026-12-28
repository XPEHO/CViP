/** Session store: signed-in user and their rights, login, password change and logout; the token stays in an HttpOnly cookie. */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as authApi from '@/api/auth/auth.api'
import type { Capability, Session, SessionUser } from '@/api/auth/auth.api'
import { ApiError } from '@/api/core/api-error'
import { setSessionExpiredHandler } from '@/api/core/http-client'

/** Session of the signed-in user. */
export const useSessionStore = defineStore('session', () => {
  const user = ref<SessionUser | null>(null)
  // Whether the server already said who is signed in (or that no one is), so each navigation does not ask again.
  let checked = false

  /** Keeps the user of an opened session; the browser holds its cookie. */
  function open(session: Session): void {
    user.value = session.user
    checked = true
  }

  /** Forgets the session on this device, without calling the server (it already ended it). */
  function clear(): void {
    user.value = null
    checked = true
  }

  /** Ends the session on the server, then on this device even if the server cannot be reached. */
  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } catch {
      // Forgotten on this page anyway. The HttpOnly cookie cannot be removed from here: if the server
      // missed the logout, the session comes back on the next page load until its token expires.
    }
    clear()
  }

  /**
   * Asks the server, once per page load, who the session cookie belongs to. Only an answer settles it:
   * if the server cannot be reached, the next navigation asks again.
   */
  async function restore(): Promise<void> {
    if (checked || user.value) return
    try {
      user.value = await authApi.getMe()
      checked = true
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) clear()
    }
  }

  /** Reads the signed-in user again, after a change of their own account; kept as it is if that fails. */
  async function refresh(): Promise<void> {
    try {
      user.value = await authApi.getMe()
    } catch {
      // Only what the menu shows is stale until the next page load.
    }
  }

  /** Signs in with an e-mail and a password. */
  async function login(email: string, password: string): Promise<SessionUser> {
    const session = await authApi.login(email, password)
    open(session)
    return session.user
  }

  /** Changes the own password; the new session replaces the old one. */
  async function changePassword(current: string, next: string): Promise<void> {
    open(await authApi.changePassword(current, next))
  }

  /** Whether the signed-in user has the right. */
  const can = (capability: Capability) => user.value?.capabilities.includes(capability) ?? false

  setSessionExpiredHandler(clear)

  return { user, can, login, logout, restore, refresh, changePassword }
})
