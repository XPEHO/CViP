/** Scenario context: current response, created items and substitution of the placeholders in texts. */
import { setWorldConstructor, World } from '@cucumber/cucumber'
import { callApi, callPage, randomClientAddress } from './http.ts'
import type { ApiResponse, PageResponse } from './http.ts'

/** Value of a field of a JSON object, or `undefined` if the body is not an object. */
export function fieldOf(body: unknown, field: string): unknown {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  return (body as Record<string, unknown>)[field]
}

/** Context shared by the steps of a scenario; one instance per scenario. */
export class CvipWorld extends World {
  /** Unique suffix: isolates the scenario data (the referentials have no deletion). */
  readonly tag = `E2E-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  /** Base rank of the levels created (high and random so the default scale is left untouched). */
  readonly rank = 1000 + Math.floor(Math.random() * 30000)
  /** Unique SIRET (14 digits) of the scenario: a SIRET belongs to a single client, and the stack is reused between runs. */
  readonly siret = `${Date.now()}${Math.floor(Math.random() * 10)}`
  /** Items created by the scenario, retrievable by their short name. */
  readonly items = new Map<string, Record<string, unknown>>()
  /** Address of the client played by the scenario (own counter for the login and page limits). */
  readonly client = randomClientAddress()
  /** Session tokens kept by name, to switch between users within a scenario. */
  readonly sessions = new Map<string, string>()
  response: ApiResponse = { status: 0, body: null, setCookies: [] }
  /** Last public page opened, and the device cookie kept for each personal link. */
  page: PageResponse = { status: 0, text: '', contentType: '', cookie: '' }
  readonly cookies = new Map<string, string>()
  /** Session token of the signed-in user; none until a sign-in step runs. */
  token: string | undefined

  /** Calls the API as the signed-in user of the scenario, or without session. */
  call(
    method: string,
    path: string,
    options: { body?: unknown; rawBody?: string } = {},
  ): Promise<ApiResponse> {
    return callApi(method, path, { ...options, token: this.token, client: this.client })
  }

  /** Opens a public page, or posts a form on it, as the client of the scenario, with the device cookie of the link if there is one. */
  async visit(path: string, form?: Record<string, string>): Promise<PageResponse> {
    // One device cookie per personal link: its page, its PDF and its request form share it.
    const link = path.replace(/\/(pdf|access-request)$/, '')
    const cookie = this.cookies.get(link)
    const page = await callPage(path, {
      ...(form ? { form } : {}),
      ...(cookie ? { cookie } : {}),
      client: this.client,
    })
    if (page.cookie) this.cookies.set(link, page.cookie)
    this.page = page
    return page
  }

  /** Replaces `{tag}`, `{siret}`, `{rank}`, `{rank+1}`, `{id:name}`, `{inDays:20}` (ISO date) and `{item:name.path}` with the scenario values. */
  fill(text: string): string {
    return text
      .replaceAll('{tag}', this.tag)
      .replaceAll('{siret}', this.siret)
      .replaceAll('{rank+1}', String(this.rank + 1))
      .replaceAll('{rank}', String(this.rank))
      .replace(/\{inDays:(\d+)\}/g, (_match, days: string) =>
        new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000).toISOString(),
      )
      .replace(/\{id:([\w-]+)\}/g, (_match, name: string) => this.idOf(name))
      .replace(/\{item:([\w-]+)\.([\w.]+)\}/g, (_match, name: string, path: string) =>
        this.valueOf(name, path),
      )
  }

  /** Value of a field of an item created earlier; `recipients.0.id` walks objects and lists. */
  valueOf(name: string, path: string): string {
    let value: unknown = this.items.get(name)
    for (const key of path.split('.')) {
      value =
        typeof value === 'object' && value !== null
          ? (value as Record<string, unknown>)[key]
          : undefined
    }
    if (typeof value !== 'string' && typeof value !== 'number')
      throw new Error(`« ${name} » n'a pas de valeur à « ${path} ».`)
    return String(value)
  }

  /** Identifier of an item created earlier in the scenario. */
  idOf(name: string): string {
    const id = this.items.get(name)?.id
    if (typeof id !== 'string')
      throw new Error(`Aucun élément « ${name} » n'a été créé dans ce scénario.`)
    return id
  }
}

setWorldConstructor(CvipWorld)
