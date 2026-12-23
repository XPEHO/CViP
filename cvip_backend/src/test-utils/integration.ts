/** Integration test utilities: ephemeral Postgres, HTTP server and fetch client. */
import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { PostgreSqlContainer } from '@testcontainers/postgresql'
import bcrypt from 'bcryptjs'
import { runner } from 'node-pg-migrate'
import pg from 'pg'

const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url))

/** JSON response of the API; `body` stays untyped, each test inspects it as needed. */
export interface ApiResponse {
  status: number
  /** Session token set by the response (`cvip_session` cookie), if any. */
  session?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any
}

/** Minimal HTTP client of the API under test. */
export interface ApiClient {
  get: (path: string) => Promise<ApiResponse>
  post: (path: string, body?: unknown) => Promise<ApiResponse>
  patch: (path: string, body?: unknown) => Promise<ApiResponse>
  put: (path: string, body?: unknown) => Promise<ApiResponse>
  delete: (path: string) => Promise<ApiResponse>
  /** Sends an already serialized body, including malformed JSON. */
  postRaw: (path: string, rawBody: string) => Promise<ApiResponse>
  /** Same client, sending the session cookie of a signed-in user. */
  as: (token: string) => ApiClient
}

/** Migrated ephemeral Postgres database; `pool` serves fixtures and direct SQL checks. */
export interface TestDatabase {
  url: string
  pool: pg.Pool
  stop: () => Promise<void>
}

/** Test HTTP server, reachable through `api`. */
export interface TestServer {
  baseUrl: string
  api: ApiClient
  close: () => Promise<void>
}

/** Runs the migrations up, or `count` of them down or up (tests of a data migration). */
export const migrate = async (databaseUrl: string, direction: 'up' | 'down', count?: number) => {
  await runner({
    databaseUrl,
    dir: MIGRATIONS_DIR,
    migrationsTable: 'pgmigrations',
    direction,
    ...(count === undefined ? {} : { count }),
    log: () => {},
  })
}

/** Rolls back the migration of this name (file name without extension) and every one applied after it. */
export const migrateBefore = async (databaseUrl: string, name: string) => {
  const pool = new pg.Pool({ connectionString: databaseUrl })
  try {
    const { rows } = await pool.query<{ name: string }>('SELECT name FROM pgmigrations ORDER BY id')
    const index = rows.findIndex((row) => row.name === name)
    if (index === -1) throw new Error(`Migration appliquée introuvable : ${name}`)
    await migrate(databaseUrl, 'down', rows.length - index)
  } finally {
    await pool.end()
  }
}

/**
 * Starts an ephemeral Postgres, runs the migrations and sets `DATABASE_URL`.
 * Call it before any dynamic import of the application: the configuration reads `DATABASE_URL` at import time.
 */
export const startTestDatabase = async (): Promise<TestDatabase> => {
  const container = await new PostgreSqlContainer('postgres:18-alpine').start()
  const url = container.getConnectionUri()
  await migrate(url, 'up')
  process.env.DATABASE_URL = url
  const pool = new pg.Pool({ connectionString: url })

  return {
    url,
    pool,
    stop: async () => {
      await pool.end()
      await container.stop()
    },
  }
}

let lastAddress = 0

/**
 * New client address, sent as `X-Forwarded-For` (the app trusts one proxy): each request counts apart
 * for the per-address rate limits, which a test of those limits sets itself.
 */
export const uniqueClientAddress = (): string => {
  lastAddress += 1
  return `10.${(lastAddress >> 16) & 255}.${(lastAddress >> 8) & 255}.${lastAddress & 255}`
}

/** Session token in the `Set-Cookie` headers of a response; an emptied cookie (logout) counts as none. */
const sessionOf = (setCookies: string[]): string | undefined =>
  setCookies
    .map((cookie) => /^cvip_session=([^;]+)/.exec(cookie)?.[1])
    .find((token) => token !== undefined)

/** Test HTTP client bound to `baseUrl`. */
const createClient = (baseUrl: string, token?: string): ApiClient => {
  /** Sends a request and returns the status and the decoded body (JSON, otherwise text). */
  const send = async (method: string, path: string, body?: string): Promise<ApiResponse> => {
    const headers: Record<string, string> = { 'x-forwarded-for': uniqueClientAddress() }
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (token) headers.cookie = `cvip_session=${token}`
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body })
    const text = await res.text()
    const isJson = res.headers.get('content-type')?.includes('json')
    return {
      status: res.status,
      session: sessionOf(res.headers.getSetCookie()),
      body: text && isJson ? JSON.parse(text) : text || undefined,
    }
  }
  /** Serializes a request body, or `undefined` when there is none. */
  const json = (body: unknown) => (body === undefined ? undefined : JSON.stringify(body))

  return {
    get: (path) => send('GET', path),
    post: (path, body) => send('POST', path, json(body)),
    patch: (path, body) => send('PATCH', path, json(body)),
    put: (path, body) => send('PUT', path, json(body)),
    delete: (path) => send('DELETE', path),
    postRaw: (path, rawBody) => send('POST', path, rawBody),
    as: (sessionToken) => createClient(baseUrl, sessionToken),
  }
}

/** Password of the accounts created by `createAccount`, compliant with the policy. */
export const TEST_PASSWORD = 'Compte-Test-2026'

/** Inserts a consultant record and its empty master CV; returns the consultant id. */
export const insertConsultant = async (
  database: TestDatabase,
  email: string,
  names: { firstName: string; lastName: string } = { firstName: 'Test', lastName: 'Exemple' },
): Promise<string> => {
  const {
    rows: [consultant],
  } = await database.pool.query(
    'INSERT INTO consultant (first_name, last_name, email) VALUES ($1, $2, $3) RETURNING id',
    [names.firstName, names.lastName, email],
  )
  await database.pool.query('INSERT INTO master_cv (consultant_id) VALUES ($1)', [consultant.id])
  return consultant.id as string
}

/** Saves a master CV as this client, on the CV as it is now: `path` is its route, `body` what is sent with the date. */
export const putCv = async (client: ApiClient, path: string, body: object) => {
  const read = await client.get(path)
  return client.put(path, { ...body, updated_at: read.body?.updated_at })
}

/** Inserts an active account with a final password (`TEST_PASSWORD`); returns its id. */
export const createAccount = async (
  database: TestDatabase,
  email: string,
  roles: string[],
  consultantId: string | null = null,
): Promise<string> => {
  const {
    rows: [account],
  } = await database.pool.query(
    `INSERT INTO app_user (email, password_hash, roles, consultant_id, must_change_password)
     VALUES ($1, $2, $3::user_role[], $4, false) RETURNING id`,
    [email, await bcrypt.hash(TEST_PASSWORD, 4), roles, consultantId],
  )
  return account.id as string
}

/** Signs in and returns a client carrying the session cookie. */
export const signIn = async (
  api: ApiClient,
  email: string,
  password = TEST_PASSWORD,
): Promise<ApiClient> => {
  const res = await api.post('/auth/login', { email, password })
  if (res.status !== 200) throw new Error(`Connexion de ${email} : ${JSON.stringify(res.body)}`)
  if (!res.session) throw new Error(`Connexion de ${email} : aucun cookie de session`)
  return api.as(res.session)
}

/** Request on a public page, from its own client address (the public pages are rate-limited per address). */
export const visit = (server: TestServer, path: string, init: RequestInit = {}) =>
  fetch(`${server.baseUrl}${path}`, {
    redirect: 'manual',
    ...init,
    headers: { 'x-forwarded-for': uniqueClientAddress(), ...init.headers },
  })

/** Creates a version of the consultant as this client and shares it with one recipient; returns the ids and the link path. */
export const shareVersion = async (client: ApiClient, consultantId: string, tag: string) => {
  const version = await client.post(`/consultants/${consultantId}/versions`, { name: `AO ${tag}` })
  assert.equal(version.status, 201, JSON.stringify(version.body))
  const issued = await client.post(`/versions/${version.body.id}/shares`, {
    recipients: [{ name: 'Alex Client', email: `alex-${tag}@client.example` }],
  })
  assert.equal(issued.status, 201, JSON.stringify(issued.body))
  const [link] = issued.body.recipients as { id: string; path: string }[]
  assert.ok(link)
  return { versionId: version.body.id as string, recipientId: link.id, path: link.path }
}

/** Asserts that a personal link answers the page « n’est plus disponible » (404). */
export const assertUnavailable = async (server: TestServer, path: string) => {
  const page = await visit(server, path)
  assert.equal(page.status, 404)
  assert.match(await page.text(), /n’est plus disponible/)
}

/**
 * Initializes the TypeORM data source, then starts the application on a free port.
 * Imports are dynamic: `startTestDatabase` must have set `DATABASE_URL` first.
 */
export const startTestServer = async (): Promise<TestServer> => {
  const { AppDataSource } = await import('../db/data-source.ts')
  const { createApp } = await import('../app.ts')
  const { createServices } = await import('../composition.ts')
  await AppDataSource.initialize()

  const server = await new Promise<Server>((resolve) => {
    const listening = createApp(createServices(AppDataSource)).listen(0, () => resolve(listening))
  })
  const baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`

  return {
    baseUrl,
    api: createClient(baseUrl),
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()))
      await AppDataSource.destroy()
    },
  }
}
