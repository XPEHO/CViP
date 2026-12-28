// Simulated backend API for UI tests: the interface is driven without account or data in the database.
import type { Page, Request } from '@playwright/test'
import type { TestUser } from './data'

/** Response given by a simulated route. */
export interface MockResponse {
  status?: number
  json?: unknown
  /** Raw text body (for the HTML previews), sent as `text/html`. */
  html?: string
  /** Headers of an `html` response. */
  headers?: Record<string, string>
}

/** What a handler knows about the request it answers. */
export interface MockContext {
  method: string
  /** Path without the `/api` prefix. */
  path: string
  query: URLSearchParams
  params: Record<string, string>
  /** Parsed JSON body, `null` when there is none. */
  body: unknown
}

/** Fixed response, or function computing it from the request. */
export type MockHandler = MockResponse | ((context: MockContext) => MockResponse)

/** Request received by the simulated API, to check what the interface sent. */
export interface RecordedCall {
  method: string
  path: string
  body: unknown
}

/** Simulated routes by `"METHOD /path"`; `:name` segments capture a value (`PATCH /users/:id`). */
export type MockRoutes = Record<string, MockHandler>

/** Compiles a route key into its method and a matcher of paths. */
function compile(key: string): {
  method: string
  names: string[]
  match: (path: string) => string[] | null
} {
  const [method = '', pattern = ''] = key.split(' ')
  const names: string[] = []
  const source = pattern
    .split('/')
    .map((segment) => {
      if (!segment.startsWith(':')) return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      names.push(segment.slice(1))
      return '([^/]+)'
    })
    .join('/')
  const regex = new RegExp(`^${source}$`)
  return { method, names, match: (path) => regex.exec(path)?.slice(1) ?? null }
}

/** Parsed JSON body of a request, `null` when it has none. */
function bodyOf(request: Request): unknown {
  try {
    return request.postDataJSON()
  } catch {
    return null
  }
}

/** Answers every `/api/*` request of the page from the routes; unknown routes get a 404 that names them. */
export async function mockApi(page: Page, routes: MockRoutes): Promise<RecordedCall[]> {
  const calls: RecordedCall[] = []
  // Without a session cookie the interface is told no one is signed in, unless the test says otherwise.
  const withSession: MockRoutes = {
    'GET /auth/me': {
      status: 401,
      json: { code: 'AUTH_REQUIRED', message: 'Authentification requise.' },
    },
    // Both counted by the menu on every page of the sales team.
    'GET /access-requests': { json: [] },
    'GET /missions/declared': { json: [] },
    // Counted by the menu of who manages the referentials.
    'GET /skills/to-review': { json: [] },
    'GET /settings': { json: { stale_after_days: 180, retention_days: 30 } },
    'GET /skill-categories': { json: [] },
    ...routes,
  }
  const compiled = Object.entries(withSession).map(([key, handler]) => ({
    ...compile(key),
    handler,
  }))

  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.slice('/api'.length)
      const method = request.method()
      const body = bodyOf(request)
      calls.push({ method, path, body })

      for (const entry of compiled) {
        const values = entry.method === method ? entry.match(path) : null
        if (!values) continue
        const params = Object.fromEntries(entry.names.map((name, i) => [name, values[i] ?? '']))
        const handler = entry.handler
        const response =
          typeof handler === 'function'
            ? handler({ method, path, query: url.searchParams, params, body })
            : handler
        if (response.html !== undefined) {
          await route.fulfill({
            status: response.status ?? 200,
            contentType: 'text/html',
            headers: response.headers ?? {},
            body: response.html,
          })
        } else {
          await route.fulfill({ status: response.status ?? 200, json: response.json ?? {} })
        }
        return
      }
      await route.fulfill({
        status: 404,
        json: { code: 'NOT_FOUND', message: `Route simulée absente : ${method} ${path}` },
      })
    },
  )
  return calls
}

/** Opens a page already signed in as the user, on the given address of the interface. */
export async function openAs(
  page: Page,
  user: TestUser,
  routes: MockRoutes,
  path: string,
): Promise<RecordedCall[]> {
  // The interface asks /auth/me who is signed in (the session cookie is HttpOnly): the mock answers the user.
  const calls = await mockApi(page, { 'GET /auth/me': { json: user }, ...routes })
  await page.goto(path)
  return calls
}
