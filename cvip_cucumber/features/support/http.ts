/** HTTP calls to the API: base address and a minimal client that never throws on an error status. */

/** Backend address, called directly (without the proxy `/api` prefix). */
export const API_URL = process.env.API_URL ?? 'http://localhost:3000'

/** API response: HTTP status and JSON body (or text, or `null` when empty). */
export interface ApiResponse {
  status: number
  body: unknown
  /** Session token set by the response (`cvip_session` cookie), if any. */
  session?: string
  /** Raw `Set-Cookie` headers, to check the attributes of the session cookie. */
  setCookies: string[]
}

/** Session token in the `Set-Cookie` headers of a response; an emptied cookie (logout) counts as none. */
const sessionOf = (response: Response): string | undefined =>
  response.headers
    .getSetCookie()
    .map((cookie) => /^cvip_session=([^;]+)/.exec(cookie)?.[1])
    .find((token) => token !== undefined)

/** Random client address, for a scenario or for a second client within one. */
export const randomClientAddress = (): string =>
  `10.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`

/**
 * Header giving the request its own client address: the API counts the login and public-page attempts per
 * client address and trusts the proxy in front of it, so each scenario plays a distinct client.
 */
const forwardedFor = (client?: string): Record<string, string> =>
  client ? { 'X-Forwarded-For': client } : {}

/** Sends a JSON request, with the session cookie when `token` is given; `rawBody` sends a deliberately invalid body. */
export async function callApi(
  method: string,
  path: string,
  options: {
    body?: unknown
    rawBody?: string
    token?: string
    client?: string
    site?: string
  } = {},
): Promise<ApiResponse> {
  const payload =
    options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body))
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(options.token ? { Cookie: `cvip_session=${options.token}` } : {}),
      ...forwardedFor(options.client),
      // `Sec-Fetch-Site`, as a browser sends it: tells the API which site the request comes from.
      ...(options.site ? { 'Sec-Fetch-Site': options.site } : {}),
    },
    body: payload,
  })
  const text = await response.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }
  }
  return {
    status: response.status,
    body,
    session: sessionOf(response),
    setCookies: response.headers.getSetCookie(),
  }
}

/** Response of a public page (HTML, no JSON): status, text and the device cookie it sets, if any. */
export interface PageResponse {
  status: number
  text: string
  contentType: string
  /** `name=value` of the cookie set by the page. */
  cookie: string
}

/** Opens a public page, or enters a password on it (form post); `cookie` is the device access kept by the browser. */
export async function callPage(
  path: string,
  options: { password?: string; cookie?: string; client?: string } = {},
): Promise<PageResponse> {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.password === undefined ? 'GET' : 'POST',
    headers: {
      ...(options.cookie ? { Cookie: options.cookie } : {}),
      ...forwardedFor(options.client),
    },
    body:
      options.password === undefined
        ? undefined
        : new URLSearchParams({ password: options.password }),
    // The redirect that follows a right password is part of what is checked.
    redirect: 'manual',
  })
  return {
    status: response.status,
    text: await response.text(),
    contentType: response.headers.get('content-type') ?? '',
    cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '',
  }
}
