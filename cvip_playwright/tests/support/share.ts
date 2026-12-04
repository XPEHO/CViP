// Creation of a real personal link through the API, for the tests of the public pages (they need an account and a share).
import type { APIRequestContext, PlaywrightWorkerArgs } from '@playwright/test'
import { BASE_URL } from './env'

/** Personal link of a recipient: path of the public page and the password to give. */
export interface PersonalLink {
  path: string
  password: string
  /** Name of the consultant whose CV is shared. */
  consultant: string
}

/** Whether the run has the E2E administrator (seeded by the stack, see the root README). */
export const hasAdministrator = (): boolean =>
  Boolean(process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD)

/** Calls the API as the given session and returns the JSON body; fails with the body on a refusal. */
async function call<T>(
  api: APIRequestContext,
  path: string,
  data: unknown,
  token?: string,
): Promise<T> {
  const response = await api.post(`/api${path}`, {
    data,
    headers: token ? { Cookie: `cvip_session=${token}` } : {},
  })
  if (!response.ok())
    throw new Error(`POST ${path} : ${response.status()} ${await response.text()}`)
  return (await response.json()) as T
}

/**
 * As the E2E administrator (session opened once by the global setup), creates a consultant, a
 * version of their CV and a share with downloading allowed, and returns the link of its only recipient.
 */
export async function issuePersonalLink(
  playwright: PlaywrightWorkerArgs['playwright'],
): Promise<PersonalLink> {
  const api = await playwright.request.newContext({ baseURL: BASE_URL })
  try {
    const token = process.env.E2E_ADMIN_TOKEN
    if (!token) throw new Error('E2E_ADMIN_TOKEN manque : la mise en place globale n’a pas tourné.')
    const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`
    const consultant = await call<{ consultant_id: string }>(
      api,
      '/users',
      {
        email: `pw-${tag}@example.org`,
        roles: ['consultant'],
        first_name: 'Camille',
        last_name: `Test${tag}`,
      },
      token,
    )
    const version = await call<{ id: string }>(
      api,
      `/consultants/${consultant.consultant_id}/versions`,
      { name: `Version ${tag}` },
      token,
    )
    const share = await call<{ recipients: { path: string; password: string }[] }>(
      api,
      `/versions/${version.id}/shares`,
      {
        recipients: [{ name: 'Alex Client', email: `alex-${tag}@client.example` }],
        expires_in_days: 7,
        allow_download: true,
      },
      token,
    )
    const [link] = share.recipients as [{ path: string; password: string }]
    return { ...link, consultant: `Camille Test${tag}` }
  } finally {
    await api.dispose()
  }
}
