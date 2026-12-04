/** Run setup: signs the E2E administrator in once and hands the session token to every worker. */
import { request } from '@playwright/test'
import { BASE_URL } from './env'
import { hasAdministrator } from './share'

/**
 * Stores the administrator session in `E2E_ADMIN_TOKEN`, which the workers inherit.
 * One login for the whole run: the API counts each attempt before checking the password, so one login
 * per worker, all at once, would lock the account for this address.
 */
export default async function globalSetup(): Promise<void> {
  if (!hasAdministrator()) return
  const api = await request.newContext({ baseURL: BASE_URL })
  try {
    const response = await api.post('/api/auth/login', {
      data: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD },
    })
    if (!response.ok())
      throw new Error(
        `Connexion de l’administrateur E2E : ${response.status()} ${await response.text()}`,
      )
    // The session is only in the HttpOnly cookie: its value is read from the Set-Cookie header.
    const cookie = response
      .headersArray()
      .find(
        ({ name, value }) =>
          name.toLowerCase() === 'set-cookie' && value.startsWith('cvip_session='),
      )
    const token = /^cvip_session=([^;]+)/.exec(cookie?.value ?? '')?.[1]
    if (!token) throw new Error('Connexion de l’administrateur E2E : aucun cookie de session.')
    process.env.E2E_ADMIN_TOKEN = token
  } finally {
    await api.dispose()
  }
}
