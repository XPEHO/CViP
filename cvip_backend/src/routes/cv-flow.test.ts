import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import {
  createAccount,
  insertConsultant,
  signIn,
  startTestDatabase,
  startTestServer,
  TEST_PASSWORD,
  uniqueClientAddress,
} from '../test-utils/integration.ts'
import type { ApiClient, TestDatabase, TestServer } from '../test-utils/integration.ts'
import { CV_DOCUMENT_FORMAT } from 'cvip_cv_render/document'
import { MAX_SHARE_RECIPIENTS } from '../services/share.service.ts'

let database: TestDatabase
let server: TestServer
let api: ApiClient
let admin: ApiClient
let sales: ApiClient

/** Changes a temporary password and returns a client with the new session. */
const activate = async (email: string, temporary: string, chosen: string) => {
  const client = await signIn(api, email, temporary)
  const res = await client.patch('/auth/me/password', {
    current_password: temporary,
    new_password: chosen,
  })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return api.as(res.session ?? '')
}

/** Request on a public page, from its own client address (the public pages are rate-limited per address). */
const visit = (path: string, init: RequestInit = {}) =>
  fetch(`${server.baseUrl}${path}`, {
    redirect: 'manual',
    ...init,
    headers: { 'x-forwarded-for': uniqueClientAddress(), ...init.headers },
  })

/** Enters a password on a personal link, from a new client address unless one is given. */
const unlock = (path: string, password: string, address?: string) =>
  visit(path, {
    method: 'POST',
    body: new URLSearchParams({ password }),
    headers: address ? { 'x-forwarded-for': address } : {},
  })

/** Login attempt from a given client address (the locks count per address). */
const loginFrom = async (address: string, email: string, password: string) => {
  const res = await fetch(`${server.baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
    body: JSON.stringify({ email, password }),
  })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

/** Device cookie set by a successful unlock (`name=value`). */
const cookieOf = (res: Response) => res.headers.get('set-cookie')?.split(';')[0] ?? ''

/** Identifiers of the differences of a version with the master CV, all or without some sections. */
const gapIds = async (versionId: string, except: string[] = []): Promise<string[]> => {
  const { body } = await sales.get(`/versions/${versionId}/diff`)
  return (body.sections as { section: string; entries: { id: string }[] }[])
    .filter(({ section }) => !except.includes(section))
    .flatMap(({ entries }) => entries.map(({ id }) => id))
}

/** Creates a client followed by the commercial; returns its identifier. */
const newClient = async (name: string): Promise<string> => {
  const { rows } = await database.pool.query<{ id: string }>(
    `INSERT INTO client (name, owner_id)
     SELECT $1, id FROM app_user WHERE email = 'commercial@example.com' RETURNING id`,
    [name],
  )
  return rows[0]!.id
}

/** Creates a version of a new consultant and shares it; returns the version id and the issued links. */
const shareNewVersion = async (tag: string, share: Record<string, unknown> = {}) => {
  const consultantId = await insertConsultant(database, `${tag}@example.com`)
  const version = await sales.post(`/consultants/${consultantId}/versions`, { name: `AO ${tag}` })
  assert.equal(version.status, 201, JSON.stringify(version.body))
  const issued = await sales.post(`/versions/${version.body.id}/shares`, {
    recipients: [
      { name: 'Alex Client', email: `alex-${tag}@client.example` },
      { name: 'Sam Client', email: `sam-${tag}@client.example` },
    ],
    ...share,
  })
  assert.equal(issued.status, 201, JSON.stringify(issued.body))
  return {
    versionId: version.body.id as string,
    links: issued.body.recipients as { id: string; path: string; password: string }[],
  }
}

before(async () => {
  database = await startTestDatabase()
  await createAccount(database, 'admin@example.com', ['admin'])
  await createAccount(database, 'commercial@example.com', ['commercial'])
  await database.pool.query(`INSERT INTO sector (name_fr) VALUES ('Banque')`)
  server = await startTestServer()
  api = server.api
  admin = await signIn(api, 'admin@example.com')
  sales = await signIn(api, 'commercial@example.com')
})

after(async () => {
  await server.close()
  await database.stop()
})

describe('authentification', () => {
  test('5 échecs verrouillent l’adresse qui les fait, sans le révéler, pas le compte', async () => {
    await createAccount(database, 'lock@example.com', ['commercial'])
    const attacker = '192.0.2.10'
    const codes: unknown[] = []
    for (let i = 0; i < 5; i++) {
      codes.push((await loginFrom(attacker, 'lock@example.com', 'faux')).body.code)
    }
    assert.deepEqual(codes, Array(5).fill('INVALID_CREDENTIALS'))
    const locked = await loginFrom(attacker, 'lock@example.com', TEST_PASSWORD)
    const unknown = await loginFrom(attacker, 'inconnu@example.com', TEST_PASSWORD)
    // A locked account and an unknown one answer exactly the same.
    assert.equal(locked.status, 401)
    assert.deepEqual(locked.body, unknown.body)

    // The owner, from their own address, still signs in: nobody can lock an account for everyone.
    assert.equal((await loginFrom('192.0.2.11', 'lock@example.com', TEST_PASSWORD)).status, 200)
    // HR sees the running lock in the list of accounts.
    const accounts = (await admin.get('/users')).body as { email: string; locked_until: unknown }[]
    assert.ok(accounts.find((a) => a.email === 'lock@example.com')?.locked_until)

    await database.pool.query(
      `UPDATE login_attempt SET locked_until = now() - interval '1 second'
       WHERE user_id = (SELECT id FROM app_user WHERE email = 'lock@example.com')`,
    )
    assert.equal((await loginFrom(attacker, 'lock@example.com', TEST_PASSWORD)).status, 200)
  })

  test('des essais simultanés ne dépassent pas la limite de 5', async () => {
    await createAccount(database, 'rafale@example.com', ['commercial'])
    const from = '192.0.2.20'
    await Promise.all(
      Array.from({ length: 12 }, () => loginFrom(from, 'rafale@example.com', 'faux')),
    )
    const {
      rows: [row],
    } = await database.pool.query(
      `SELECT a.failed_attempts, a.locked_until > now() AS locked
       FROM login_attempt a JOIN app_user u ON u.id = a.user_id WHERE u.email = 'rafale@example.com'`,
    )
    assert.equal(row.locked, true)
    assert.equal(row.failed_attempts, 0)
    assert.equal(
      (await loginFrom(from, 'rafale@example.com', TEST_PASSWORD)).body.code,
      'INVALID_CREDENTIALS',
    )
  })

  test('l’adresse cliente n’est pas stockée, seulement son empreinte', async () => {
    await createAccount(database, 'empreinte@example.com', ['commercial'])
    await loginFrom('192.0.2.40', 'empreinte@example.com', 'faux')
    const {
      rows: [row],
    } = await database.pool.query(
      `SELECT a.client_key FROM login_attempt a JOIN app_user u ON u.id = a.user_id
       WHERE u.email = 'empreinte@example.com'`,
    )
    assert.match(row.client_key, /^[0-9a-f]{64}$/)
  })

  test('la réinitialisation par les RH lève le verrou', async () => {
    const id = await createAccount(database, 'leve@example.com', ['commercial'])
    const from = '192.0.2.50'
    for (let i = 0; i < 5; i++) await loginFrom(from, 'leve@example.com', 'faux')
    const reset = await admin.post(`/users/${id}/reset-password`)
    const temporary = reset.body.temporary_password as string
    assert.equal((await loginFrom(from, 'leve@example.com', temporary)).status, 200)
  })

  test('la limite de connexions compte chaque adresse cliente à part', async () => {
    /** Login attempt from a given client address. */
    const attempt = (address: string) =>
      fetch(`${server.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
        body: JSON.stringify({ email: 'personne@example.com', password: 'faux' }),
      })
    for (let i = 0; i < 20; i++) assert.equal((await attempt('192.0.2.1')).status, 401)
    const blocked = await attempt('192.0.2.1')
    assert.equal(blocked.status, 429)
    assert.equal(((await blocked.json()) as { code: string }).code, 'TOO_MANY_REQUESTS')
    assert.equal((await attempt('192.0.2.2')).status, 401)
  })

  test('un mot de passe provisoire doit être changé avant tout accès, et expire', async () => {
    const created = await admin.post('/users', { email: 'temp@example.com', roles: ['manager'] })
    const temporary = created.body.temporary_password as string
    const client = await signIn(api, 'temp@example.com', temporary)
    const me = await client.get('/auth/me')
    assert.equal(me.body.must_change_password, true)
    assert.equal((await client.get('/consultants')).body.code, 'PASSWORD_CHANGE_REQUIRED')
    assert.equal((await client.get('/users')).body.code, 'PASSWORD_CHANGE_REQUIRED')
    const weak = await client.patch('/auth/me/password', {
      current_password: temporary,
      new_password: 'court',
    })
    assert.equal(weak.body.code, 'WEAK_PASSWORD')
    // Keeping the password HR handed over would make it final.
    const same = await client.patch('/auth/me/password', {
      current_password: temporary,
      new_password: temporary,
    })
    assert.equal(same.status, 400)
    assert.equal(same.body.code, 'WEAK_PASSWORD')
    assert.equal((await client.get('/auth/me')).body.must_change_password, true)

    await database.pool.query(
      `UPDATE app_user SET temporary_password_expires_at = now() - interval '1 second' WHERE email = 'temp@example.com'`,
    )
    const expired = await api.post('/auth/login', {
      email: 'temp@example.com',
      password: temporary,
    })
    assert.equal(expired.body.code, 'TEMPORARY_PASSWORD_EXPIRED')
  })

  test('la désactivation, la réinitialisation et la déconnexion coupent les sessions', async () => {
    const created = await admin.post('/users', { email: 'off@example.com', roles: ['commercial'] })
    const session = await activate(
      'off@example.com',
      created.body.temporary_password,
      'Nouveau-Mdp-2026',
    )
    assert.equal((await session.get('/consultants')).status, 200)
    await admin.patch(`/users/${created.body.id}`, { active: false })
    assert.equal((await session.get('/consultants')).body.code, 'INVALID_TOKEN')
    await admin.patch(`/users/${created.body.id}`, { active: true })

    const second = await signIn(api, 'off@example.com', 'Nouveau-Mdp-2026')
    await admin.post(`/users/${created.body.id}/reset-password`)
    assert.equal((await second.get('/auth/me')).body.code, 'INVALID_TOKEN')

    await createAccount(database, 'logout@example.com', ['commercial'])
    const leaving = await signIn(api, 'logout@example.com')
    const otherDevice = await signIn(api, 'logout@example.com')
    assert.equal((await leaving.post('/auth/logout')).status, 204)
    assert.equal((await leaving.get('/auth/me')).body.code, 'INVALID_TOKEN')
    assert.equal((await otherDevice.get('/auth/me')).body.code, 'INVALID_TOKEN')
  })

  test('une session dure 8 h et un jeton expiré est refusé', async () => {
    await createAccount(database, 'expire@example.com', ['commercial'])
    const login = await api.post('/auth/login', {
      email: 'expire@example.com',
      password: TEST_PASSWORD,
    })
    const token = login.session ?? ''
    // Same module instance as the server's: same secret, so only the expiry differs.
    const { expiryOf, readPayload, signPayload } = await import('../utils/secrets.ts')
    const lifetime = expiryOf(token).getTime() - Date.now()
    assert.ok(lifetime > 8 * 3600_000 - 60_000 && lifetime <= 8 * 3600_000, String(lifetime))

    const { sub, sv } = readPayload(token) ?? {}
    const expired = signPayload({ sub, sv }, '-1s')
    assert.equal((await api.as(token).get('/auth/me')).status, 200)
    const refused = await api.as(expired).get('/auth/me')
    assert.equal(refused.status, 401)
    assert.equal(refused.body.code, 'INVALID_TOKEN')
  })

  test('la session est un cookie HttpOnly et SameSite=Strict, jamais lisible dans la réponse', async () => {
    await createAccount(database, 'cookie@example.com', ['commercial'])
    const res = await rawLogin('cookie@example.com')
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('cvip_session=')) ?? ''
    assert.match(cookie, /; HttpOnly/i)
    assert.match(cookie, /; SameSite=Strict/i)
    assert.equal(((await res.json()) as { token?: string }).token, undefined)
  })

  test('un jeton envoyé en en-tête Authorization n’ouvre pas de session', async () => {
    await createAccount(database, 'bearer@example.com', ['commercial'])
    const token = (
      await api.post('/auth/login', { email: 'bearer@example.com', password: TEST_PASSWORD })
    ).session
    const res = await fetch(`${server.baseUrl}/auth/me`, {
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': uniqueClientAddress() },
    })
    assert.equal(res.status, 401)
  })

  test('la déconnexion efface le cookie de session', async () => {
    await createAccount(database, 'sortie@example.com', ['commercial'])
    const client = await signIn(api, 'sortie@example.com')
    const res = await fetch(`${server.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        cookie: `cvip_session=${(await api.post('/auth/login', { email: 'sortie@example.com', password: TEST_PASSWORD })).session}`,
        'x-forwarded-for': uniqueClientAddress(),
      },
    })
    assert.equal(res.status, 204)
    assert.match(res.headers.getSetCookie().join(), /cvip_session=;.*Expires=Thu, 01 Jan 1970/)
    assert.equal((await client.get('/auth/me')).body.code, 'INVALID_TOKEN')
  })

  test('une écriture envoyée par un autre site est refusée, celle de l’application passe', async () => {
    await createAccount(database, 'csrf@example.com', ['commercial'])
    const crossSite = await rawLogin('csrf@example.com', 'cross-site')
    assert.equal(crossSite.status, 403)
    assert.equal(((await crossSite.json()) as { code: string }).code, 'CROSS_SITE_REQUEST')
    assert.equal((await rawLogin('csrf@example.com', 'same-origin')).status, 200)
  })

  test('changer son mot de passe ferme les autres sessions', async () => {
    await createAccount(database, 'change@example.com', ['manager'])
    const first = await signIn(api, 'change@example.com')
    const second = await signIn(api, 'change@example.com')
    const changed = await first.patch('/auth/me/password', {
      current_password: TEST_PASSWORD,
      new_password: 'Autre-Mdp-2026',
    })
    assert.equal(changed.status, 200, JSON.stringify(changed.body))
    assert.equal((await second.get('/auth/me')).body.code, 'INVALID_TOKEN')
    assert.equal((await api.as(changed.session ?? '').get('/auth/me')).status, 200)
  })

  test('seuls les RH et administrateurs gèrent les comptes', async () => {
    assert.equal((await sales.get('/users')).body.code, 'FORBIDDEN')
    assert.equal((await api.get('/users')).body.code, 'AUTH_REQUIRED')
  })
})

describe('CV maître, version et partage', () => {
  test('parcours complet du consultant au client', async () => {
    const consultantAccount = await admin.post('/users', {
      email: 'camille@example.com',
      roles: ['consultant'],
      first_name: 'Camille',
      last_name: 'Exemple',
    })
    assert.equal(consultantAccount.status, 201, JSON.stringify(consultantAccount.body))
    const consultantId = consultantAccount.body.consultant_id as string

    // The consultant fills in their master CV.
    const consultant = await activate(
      'camille@example.com',
      consultantAccount.body.temporary_password,
      'Consultant-2026',
    )
    const saved = await consultant.put(`/consultants/${consultantId}/cv`, {
      content: {
        job_title: 'Développeuse full-stack',
        years_of_experience: 7,
        summary: 'Développeuse **Vue** et Node.',
        ai_expertise: 'Revue de code assistée par IA.',
        skills: [
          { name: 'Vue.js', level: 5, years: 6 },
          { name: 'PostgreSQL', level: 3, years: 4 },
        ],
        languages: [{ code: 'en', level: 'C1' }],
        education: [{ degree: 'Ingénieure', school: 'École fictive', year: 2018 }],
        certifications: [],
        experiences: [
          {
            company: 'Client fictif',
            title: 'Tech lead',
            start_date: '2023-01-01',
            end_date: null,
            description: 'Refonte du portail.',
            skills: ['Vue.js', 'PostgreSQL'],
          },
          {
            kind: 'previous',
            company: 'Autre client',
            title: 'Développeuse',
            start_date: '2020-01-01',
            end_date: '2022-12-31',
            description: '',
            skills: ['PostgreSQL'],
          },
        ],
        sectors: ['banque'],
        interests: '',
      },
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    assert.deepEqual(saved.body.content.experiences[0].skills, ['Vue.js', 'PostgreSQL'])
    assert.deepEqual(saved.body.content.experiences[1].skills, ['PostgreSQL'])
    // The referential gives its canonical name back.
    assert.deepEqual(saved.body.content.sectors, ['Banque'])
    assert.equal(saved.body.content.first_name, 'Camille')
    assert.equal(saved.body.content.ai_expertise, 'Revue de code assistée par IA.')
    assert.deepEqual(
      saved.body.content.experiences.map((e: { kind: string }) => e.kind),
      ['mission', 'previous'],
    )
    // The category of a skill comes from the referential, never from the CV.
    await database.pool.query(`UPDATE skill SET category = 'Front-end' WHERE name = 'Vue.js'`)

    // Another consultant's CV and the versions stay out of reach of the consultant.
    assert.equal((await consultant.get('/consultants')).body.code, 'FORBIDDEN')
    assert.equal(
      (await consultant.post(`/consultants/${consultantId}/versions`, { name: 'x' })).body.code,
      'FORBIDDEN',
    )

    // The commercial creates and adapts a version.
    const found = await sales.get('/consultants?q=vue')
    assert.equal(found.body.length, 1)
    // Every skill of the CV, in the order of the CV, so the list shows who matches without opening it.
    assert.deepEqual(found.body[0].skills, ['Vue.js', 'PostgreSQL'])
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO Banque' })
    assert.equal(version.status, 201)
    assert.equal(version.body.content.skills[0].category, 'Front-end')
    const updated = await sales.patch(`/versions/${version.body.id}`, {
      layout: {
        order: ['experience', 'summary'],
        hidden: ['languages'],
        featured_categories: ['Front-end'],
        anonymized: true,
      },
      status: 'ready',
    })
    assert.equal(updated.status, 200, JSON.stringify(updated.body))
    assert.equal(updated.body.layout.order[0], 'experience')
    assert.deepEqual(updated.body.layout.featured_categories, ['Front-end'])
    const preview = await sales.get(`/versions/${version.body.id}/preview`)
    assert.match(preview.body, /C\. E\./)
    assert.doesNotMatch(preview.body, /Camille Exemple/)
    // Tiles: global experience, then the category chosen for the call for tenders.
    assert.match(preview.body, /<strong>7 ans<\/strong>\s*<span>Expérience globale/)
    assert.match(preview.body, /<strong>Front-end<\/strong>\s*<span>Vue\.js/)
    assert.match(preview.body, /Expertise IA/)
    assert.match(preview.body, /Expériences antérieures/)

    // The commercial rewrites the title and summary, and reorders the skills and the experiences.
    const { content } = updated.body
    const adapted = await sales.patch(`/versions/${version.body.id}`, {
      content: {
        ...content,
        job_title: 'Tech lead Vue',
        summary: 'Synthèse **réécrite** pour l’appel d’offres.',
        skills: [content.skills[1], content.skills[0]],
        sectors: ['Banque', 'Finance durable'],
        experiences: [content.experiences[1], content.experiences[0]],
      },
    })
    assert.equal(adapted.status, 200, JSON.stringify(adapted.body))
    assert.equal(adapted.body.content.job_title, 'Tech lead Vue')
    assert.equal(adapted.body.content.summary, 'Synthèse **réécrite** pour l’appel d’offres.')
    assert.deepEqual(
      adapted.body.content.skills.map((s: { name: string }) => s.name),
      ['PostgreSQL', 'Vue.js'],
    )
    // A version names the sectors as it likes, only the master CV follows the referential.
    assert.deepEqual(adapted.body.content.sectors, ['Banque', 'Finance durable'])
    // Rewriting is not a difference: the master CV did not change.
    assert.equal(adapted.body.outdated, false)
    assert.deepEqual(
      adapted.body.content.experiences.map((e: { company: string }) => e.company),
      ['Autre client', 'Client fictif'],
    )
    const rewritten = (await sales.get(`/versions/${version.body.id}/preview`)).body as string
    assert.match(rewritten, /Tech lead Vue/)
    // The Markdown markers must be gone, not shown.
    assert.match(rewritten, /Synthèse <strong>réécrite<\/strong>/)
    assert.ok(rewritten.indexOf('PostgreSQL') < rewritten.lastIndexOf('Vue.js'))
    assert.doesNotMatch(rewritten, /Spécialiste/)
    // Whatever their order, missions come first and previous positions in their own section.
    const positions = [
      'Parcours professionnel',
      'Client fictif',
      'Expériences antérieures',
      'Autre client',
    ].map((text) => rewritten.indexOf(text))
    assert.deepEqual(
      positions,
      [...positions].sort((a, b) => a - b),
    )
    assert.ok(positions.every((position) => position >= 0))
    for (const invalid of ['<b>HTML</b>', 'x'.repeat(10_001)]) {
      const refused = await sales.patch(`/versions/${version.body.id}`, {
        content: { ...content, summary: invalid },
      })
      assert.equal(refused.body.code, 'VALIDATION_ERROR', invalid.slice(0, 20))
    }

    // A change of the master CV leaves the version frozen but flags it as outdated.
    await consultant.put(`/consultants/${consultantId}/cv`, {
      content: { ...saved.body.content, job_title: 'Architecte' },
    })
    const outdated = await sales.get(`/versions/${version.body.id}`)
    assert.equal(outdated.body.outdated, true)
    // The version keeps its own rewritten title.
    assert.equal(outdated.body.content.job_title, 'Tech lead Vue')
    // The detail of the gap takes the master CV as the source: the version holds its rewritten title.
    const gap = await sales.get(`/versions/${version.body.id}/diff`)
    assert.equal(gap.status, 200, JSON.stringify(gap.body))
    const titles = (gap.body.sections as { section: string; entries: unknown[] }[]).find(
      (section) => section.section === 'jobTitle',
    )
    const [id] = await gapIds(version.body.id)
    assert.deepEqual(titles?.entries, [
      {
        id,
        kind: 'modified',
        changes: [{ field: 'jobTitle', before: 'Tech lead Vue', after: 'Architecte' }],
      },
    ])

    // The list shows the versions without their content.
    const list = await consultant.get(`/consultants/${consultantId}/versions`)
    assert.equal(list.body[0].outdated, true)
    assert.equal(list.body[0].content, undefined)

    // HR fills in the commercial's name and phone, shown on the CVs the commercial sends.
    const accounts = (await admin.get('/users')).body as { id: string; email: string }[]
    const commercialId = accounts.find((a) => a.email === 'commercial@example.com')?.id
    const contact = await admin.patch(`/users/${commercialId}`, {
      name: 'Dominique Commerce',
      phone: '03 20 00 00 00',
    })
    assert.equal(contact.status, 200, JSON.stringify(contact.body))
    assert.equal(contact.body.phone, '03 20 00 00 00')

    // Share with one recipient: personal link and password, shown once.
    const share = await sales.post(`/versions/${version.body.id}/shares`, {
      recipients: [{ name: 'Alex Client', email: 'alex@client.example' }],
      allow_download: true,
    })
    assert.equal(share.status, 201, JSON.stringify(share.body))
    assert.equal((await sales.get(`/versions/${version.body.id}`)).body.status, 'sent')
    const [recipient] = share.body.recipients
    assert.match(recipient.path, /^\/p\/[\w-]{43}$/)

    const locked = await visit(recipient.path)
    const lockedHtml = await locked.text()
    assert.match(lockedHtml, /mot de passe/i)
    assert.doesNotMatch(lockedHtml, /Tech lead/)
    assert.match(locked.headers.get('x-robots-tag') ?? '', /noindex/)

    assert.equal((await unlock(recipient.path, 'mauvais')).status, 401)
    const unlocked = await unlock(recipient.path, recipient.password)
    assert.equal(unlocked.status, 303)
    const cookie = cookieOf(unlocked)
    const page = await visit(recipient.path, { headers: { cookie } })
    const html = await page.text()
    assert.match(html, /Tech lead/)
    assert.match(html, /Alex Client/)
    assert.match(html, /cv\.pdf|\/pdf/)
    // The commercial who shared the CV is the client's business engineer.
    assert.match(html, /Ingénieur d’affaires : <strong>Dominique Commerce<\/strong>/)
    assert.match(html, /commercial@example\.com<\/a> • 03 20 00 00 00/)
    const pdf = await visit(`${recipient.path}/pdf`, { headers: { cookie } })
    assert.equal(pdf.status, 200)
    assert.equal(pdf.headers.get('content-type'), 'application/pdf')

    // The views are traced per recipient, then revocation closes the link.
    const shares = await sales.get(`/versions/${version.body.id}/shares`)
    assert.equal(shares.body[0].recipients[0].views, 1)
    assert.equal(shares.body[0].recipients[0].downloads, 1)
    // A disabled account (a commercial who left) is no longer shown to the client.
    await admin.patch(`/users/${commercialId}`, { active: false })
    const orphan = await (await visit(recipient.path, { headers: { cookie } })).text()
    assert.doesNotMatch(orphan, /Ingénieur d’affaires/)
    // Disabling ended the commercial's sessions: back to an active account and a new session.
    await admin.patch(`/users/${commercialId}`, { active: true })
    sales = await signIn(api, 'commercial@example.com')
    await sales.post(`/share-recipients/${recipient.id}/revoke`)
    assert.equal((await visit(recipient.path, { headers: { cookie } })).status, 404)
  })

  test('une version se renomme et se duplique ; son PDF garde un nom accentué', async () => {
    const consultantId = await insertConsultant(database, 'pdf@example.com', {
      firstName: 'Zoé',
      lastName: 'Łukasiewicz',
    })
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })
    const renamed = await sales.patch(`/versions/${version.body.id}`, { name: 'Œuvre énergie' })
    assert.equal(renamed.body.name, 'Œuvre énergie')
    const copy = await sales.post(`/versions/${version.body.id}/duplicate`)
    assert.equal(copy.status, 201)
    assert.equal(copy.body.name, 'Œuvre énergie (copie)')

    const pdf = await fetch(`${server.baseUrl}/versions/${version.body.id}/pdf`, {
      headers: { cookie: (await sessionCookieOf('commercial@example.com')) ?? '' },
    })
    assert.equal(pdf.status, 200)
    const disposition = pdf.headers.get('content-disposition') ?? ''
    assert.match(disposition, /^attachment;/)
    assert.match(disposition, /filename\*=UTF-8''/)
    assert.match(decodeURIComponent(disposition), /Łukasiewicz-Œuvre_énergie\.pdf/)
  })

  test('une version reprend ou garde ses écarts un par un, avec les choix du commercial', async () => {
    const consultantId = await insertConsultant(database, 'resync@example.com')
    const mission = (company: string, start: string, description = '') => ({
      company,
      title: 'Développeuse',
      start_date: start,
      end_date: null,
      description,
      skills: [],
    })
    const saveMaster = async (skills: string[], experiences: unknown[]) => {
      const res = await admin.put(`/consultants/${consultantId}/cv`, {
        content: {
          job_title: 'Développeuse',
          years_of_experience: 5,
          summary: 'Synthèse du CV maître.',
          ai_expertise: '',
          skills: skills.map((name) => ({ name, level: 3, years: 2 })),
          languages: [],
          education: [],
          certifications: [],
          experiences,
          sectors: [],
          interests: '',
        },
      })
      assert.equal(res.status, 200, JSON.stringify(res.body))
    }
    await saveMaster(
      ['Resync-Vue', 'Resync-Node'],
      [mission('Alpha', '2023-01-01'), { ...mission('Beta', '2020-01-01'), kind: 'previous' }],
    )
    await database.pool.query(`UPDATE skill SET category = 'Front-end' WHERE name = 'Resync-Vue'`)

    // The commercial adapts the version.
    const created = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO resync' })
    const versionPath = `/versions/${created.body.id}`
    const { content } = created.body
    const adapted = await sales.patch(versionPath, {
      content: {
        ...content,
        summary: 'Synthèse réécrite.',
        skills: [content.skills[1], content.skills[0]],
        experiences: [{ ...content.experiences[1], hidden: true }, content.experiences[0]],
      },
      layout: { ...created.body.layout, featured_categories: ['Front-end'], anonymized: true },
    })
    assert.equal(adapted.status, 200, JSON.stringify(adapted.body))

    // The referential gives a skill a category, then the master CV changes.
    await database.pool.query(`UPDATE skill SET category = 'Full-Stack' WHERE name = 'Resync-Node'`)
    // The master CV itself is unchanged: the referential alone puts the version out of date.
    assert.equal((await sales.get(versionPath)).body.outdated, true)
    const listedBefore = await sales.get(`/consultants/${consultantId}/versions`)
    assert.equal(listedBefore.body[0].outdated, true)
    await saveMaster(
      ['Resync-Vue', 'Resync-Node', 'Resync-Go'],
      [
        mission('Gamma', '2025-01-01'),
        mission('Alpha', '2023-01-01', 'Refonte du portail.'),
        { ...mission('Beta', '2020-01-01'), kind: 'previous' },
      ],
    )
    assert.equal((await sales.get(versionPath)).body.outdated, true)

    // Only those who write versions take the differences.
    await createAccount(database, 'rh-resync@example.com', ['hr'])
    const hr = await signIn(api, 'rh-resync@example.com')
    assert.equal((await hr.post(`${versionPath}/resync`, { take: [] })).body.code, 'FORBIDDEN')

    const take = await gapIds(created.body.id)
    const resynced = await sales.post(`${versionPath}/resync`, { take })
    assert.equal(resynced.status, 200, JSON.stringify(resynced.body))
    assert.deepEqual(resynced.body.removed_featured_categories, [])
    const { content: merged, layout } = resynced.body
    assert.equal(merged.summary, 'Synthèse réécrite.')
    assert.deepEqual(
      merged.skills.map((s: { name: string; category: string | null }) => [s.name, s.category]),
      [
        ['Resync-Node', 'Full-Stack'],
        ['Resync-Vue', 'Front-end'],
        ['Resync-Go', null],
      ],
    )
    assert.deepEqual(
      merged.experiences.map((e: { company: string; hidden?: boolean; description: string }) => [
        e.company,
        e.hidden === true,
        e.description,
      ]),
      [
        ['Gamma', false, ''],
        ['Beta', true, ''],
        ['Alpha', false, 'Refonte du portail.'],
      ],
    )
    assert.deepEqual(layout.featured_categories, ['Front-end'])
    assert.equal(layout.anonymized, true)
    // Nothing is written until the version is saved, with the differences then decided.
    assert.deepEqual((await sales.get(versionPath)).body.content, adapted.body.content)
    const saved = await sales.patch(versionPath, { content: merged, layout, settled_gaps: take })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    assert.equal(saved.body.outdated, false)
    assert.deepEqual(saved.body.content, merged)
    const listed = await sales.get(`/consultants/${consultantId}/versions`)
    assert.equal(listed.body[0].outdated, false)
    // The master CV is left untouched.
    const master = await admin.get(`/consultants/${consultantId}/cv`)
    assert.equal(master.body.content.summary, 'Synthèse du CV maître.')

    // The master summary changes: refused, it stays as rewritten and no longer counts…
    const { content: current } = master.body
    const path = `/consultants/${consultantId}/cv`
    await admin.put(path, { content: { ...current, summary: 'Autre synthèse.' } })
    const [gap] = await gapIds(created.body.id)
    assert.ok(gap)
    const kept = await sales.patch(versionPath, { settled_gaps: [gap] })
    assert.equal(kept.body.outdated, false)
    assert.equal(kept.body.content.summary, 'Synthèse réécrite.')
    // … until the master CV changes there again; the identifier of the former difference is then refused.
    await admin.put(path, { content: { ...current, summary: 'Encore une autre.' } })
    assert.equal((await sales.get(versionPath)).body.outdated, true)
    const stale = await sales.post(`${versionPath}/resync`, { take: [gap] })
    assert.equal(stale.status, 409)
    assert.equal(stale.body.code, 'VERSION_GAP_CHANGED')

    // A category no longer carried by a skill shown leaves the tiles.
    const taken = await sales.post(`${versionPath}/resync`, {
      take: await gapIds(created.body.id),
      content: {
        ...merged,
        skills: merged.skills.map((s: { name: string }) =>
          s.name === 'Resync-Vue' ? { ...s, hidden: true } : s,
        ),
      },
    })
    assert.equal(taken.status, 200, JSON.stringify(taken.body))
    assert.equal(taken.body.content.summary, 'Encore une autre.')
    assert.deepEqual(taken.body.layout.featured_categories, [])
    assert.deepEqual(taken.body.removed_featured_categories, ['Front-end'])

    for (const body of [{}, { take: ['x'] }, { take: [], autre: true }]) {
      const refused = await sales.post(`${versionPath}/resync`, body)
      assert.equal(refused.body.code, 'VALIDATION_ERROR', JSON.stringify(body))
    }
    const missing = await sales.post(`/versions/${crypto.randomUUID()}/resync`, { take: [] })
    assert.equal(missing.body.code, 'VERSION_NOT_FOUND')

    // Once sent, the version is what the client received: it is duplicated rather than brought up to date.
    await sales.patch(versionPath, { status: 'sent' })
    for (const locked of [
      await sales.post(`${versionPath}/resync`, { take: [] }),
      await sales.patch(versionPath, { settled_gaps: [] }),
    ]) {
      assert.equal(locked.status, 409)
      assert.equal(locked.body.code, 'VERSION_LOCKED')
    }
    // The copy still has the same difference to decide.
    const copy = await sales.post(`${versionPath}/duplicate`)
    assert.equal((await gapIds(copy.body.id)).length, 1)
  })

  test('une version garde le client choisi, visible du consultant, puis figé après l’envoi', async () => {
    const consultantId = await insertConsultant(database, 'client-version@example.com')
    await createAccount(database, 'client-version@example.com', ['consultant'], consultantId)
    const owner = await signIn(api, 'client-version@example.com')
    const [alpha, beta, archived] = [
      await newClient('Client Alpha'),
      await newClient('Client Beta'),
      await newClient('Client archivé'),
    ]
    await database.pool.query('UPDATE client SET archived_at = now() WHERE id = $1', [archived])
    const versions = `/consultants/${consultantId}/versions`

    for (const client_id of [archived, crypto.randomUUID()]) {
      const refused = await sales.post(versions, { name: 'AO', client_id })
      assert.equal(refused.status, 400)
      assert.equal(refused.body.code, 'VERSION_INVALID_REFERENCE')
    }
    const created = await sales.post(versions, { name: 'AO', client_id: alpha })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    assert.deepEqual(created.body.client, { id: alpha, name: 'Client Alpha' })
    const path = `/versions/${created.body.id}`
    assert.equal((await owner.get(versions)).body[0].client.name, 'Client Alpha')

    const refused = await sales.patch(path, { client_id: archived })
    assert.equal(refused.body.code, 'VERSION_INVALID_REFERENCE')
    const changed = await sales.patch(path, { client_id: beta })
    assert.deepEqual(changed.body.client, { id: beta, name: 'Client Beta' })
    assert.equal((await sales.patch(path, { client_id: null })).body.client, null)
    await sales.patch(path, { client_id: beta, status: 'sent' })
    assert.equal((await sales.patch(path, { client_id: alpha })).body.code, 'VERSION_LOCKED')

    // The client was archived since: a copy keeps it, but no other version takes it.
    await database.pool.query('UPDATE client SET archived_at = now() WHERE id = $1', [beta])
    const copy = await sales.post(`${path}/duplicate`)
    assert.equal(copy.status, 201, JSON.stringify(copy.body))
    assert.equal(copy.body.client.id, beta)
    const renamed = await sales.patch(`/versions/${copy.body.id}`, { name: 'X', client_id: beta })
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body))
    const other = await sales.post(`${path}/duplicate`, { name: 'Suite', client_id: alpha })
    assert.deepEqual([other.body.name, other.body.client.id], ['Suite', alpha])
  })

  test('enregistrer le CV maître sans rien changer ne change ni sa date ni l’écart de ses versions', async () => {
    const consultantId = await insertConsultant(database, 'inchange@example.com')
    const path = `/consultants/${consultantId}/cv`
    const initial = {
      job_title: 'Développeuse',
      years_of_experience: 5,
      summary: 'Synthèse **fictive**.',
      ai_expertise: 'Revue de code assistée.',
      skills: [
        { name: 'Inchange-Vue', level: 3, years: 2 },
        { name: 'Inchange-Node', level: null, years: null },
      ],
      languages: [{ code: 'en', level: 'B2' }],
      education: [{ degree: 'Master', school: 'École fictive', year: 2018 }],
      certifications: [
        {
          title: 'Certification fictive',
          organization: null,
          obtained_on: '2022-03-01',
          expires_on: null,
        },
      ],
      experiences: [
        {
          company: 'Alpha',
          title: 'Développeuse',
          start_date: '2023-01-01',
          end_date: null,
          description: 'Portail.',
          skills: ['Inchange-Vue', 'Inchange-Node'],
        },
        {
          kind: 'previous',
          company: 'Beta',
          title: 'Stagiaire',
          start_date: '2018-01-01',
          end_date: '2018-06-30',
          description: '',
          skills: [],
        },
      ],
      sectors: ['Banque'],
      interests: 'Randonnée',
    }
    assert.equal((await admin.put(path, { content: initial })).status, 200)
    const created = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })
    const versionPath = `/versions/${created.body.id}`
    const before = (await admin.get(path)).body
    assert.equal((await sales.get(versionPath)).body.outdated, false)

    // As read, then as first typed: both give the stored CV back.
    for (const content of [before.content, initial]) {
      const saved = await admin.put(path, { content })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      assert.deepEqual(saved.body, before)
      assert.equal((await sales.get(versionPath)).body.outdated, false)
    }

    // The order of a version is its own: reordering the master CV changes nothing there.
    const reversed = { ...before.content, skills: [...before.content.skills].reverse() }
    assert.equal((await admin.put(path, { content: reversed })).status, 200)
    assert.equal((await sales.get(versionPath)).body.outdated, false)

    // Any other change counts.
    const { content } = before
    const changes = [
      { summary: 'Autre synthèse.' },
      { skills: [{ ...content.skills[0], years: 3 }, content.skills[1]] },
      { languages: [{ code: 'en', level: 'C1' }] },
      { education: [] },
      { certifications: [{ ...content.certifications[0], expires_on: '2030-03-01' }] },
      { experiences: [{ ...content.experiences[0], skills: ['Inchange-Vue'] }] },
      { sectors: [] },
    ]
    for (const change of changes) {
      // Back to the initial CV: each change is judged on its own.
      assert.equal((await admin.put(path, { content: initial })).status, 200)
      assert.equal((await sales.get(versionPath)).body.outdated, false)
      const saved = await admin.put(path, { content: { ...content, ...change } })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      assert.equal((await sales.get(versionPath)).body.outdated, true, JSON.stringify(change))
    }
  })

  test('une version enregistre le format de son document et refuse un format qu’elle ne lit pas', async () => {
    const { versionId, links } = await shareNewVersion('format')
    const stored = await database.pool.query<{ document_format: number }>(
      'SELECT document_format FROM cv_version WHERE id = $1',
      [versionId],
    )
    assert.equal(stored.rows[0]?.document_format, CV_DOCUMENT_FORMAT)

    await database.pool.query('UPDATE cv_version SET document_format = $2 WHERE id = $1', [
      versionId,
      CV_DOCUMENT_FORMAT + 1,
    ])
    const read = await sales.get(`/versions/${versionId}`)
    assert.equal(read.status, 500)
    assert.equal(read.body.code, 'INTERNAL_ERROR')
    // The client's page is not rendered from a document half-understood either.
    assert.equal((await visit(links[0]?.path ?? '')).status, 500)
  })

  test('un CV maître refuse un secteur inconnu et une compétence désactivée', async () => {
    const consultantId = await insertConsultant(database, 'refus-cv@example.com')
    const empty = { summary: '', interests: '', skills: [], experiences: [], sectors: [] }
    const sector = await admin.put(`/consultants/${consultantId}/cv`, {
      content: { ...empty, sectors: ['Spatial'] },
    })
    assert.equal(sector.body.code, 'CV_SECTOR_UNKNOWN')
    await database.pool.query(`INSERT INTO skill (name, active) VALUES ('Cobol désactivé', false)`)
    const skill = await admin.put(`/consultants/${consultantId}/cv`, {
      content: { ...empty, skills: [{ name: 'Cobol désactivé' }] },
    })
    assert.equal(skill.status, 409)
    assert.equal(skill.body.code, 'SKILL_DISABLED')
  })
})

describe('aperçu du CV maître en cours de saisie', () => {
  const draft = {
    first_name: 'Nom',
    last_name: 'Usurpé',
    job_title: 'Architecte en cours de saisie',
    summary: '',
    interests: '',
    skills: [{ name: 'Compétence jamais enregistrée' }],
    experiences: [],
    sectors: [],
  }

  test('rend le contenu envoyé sans rien écrire : ni CV, ni référentiel, ni écart des versions', async () => {
    const consultantId = await insertConsultant(database, 'brouillon@example.com')
    await createAccount(database, 'brouillon@example.com', ['consultant'], consultantId)
    const owner = await signIn(api, 'brouillon@example.com')
    const before = await owner.get(`/consultants/${consultantId}/cv`)
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })

    const preview = await owner.post(`/consultants/${consultantId}/cv/preview`, { content: draft })

    assert.equal(preview.status, 200, JSON.stringify(preview.body))
    assert.match(preview.body, /Architecte en cours de saisie/)
    assert.match(preview.body, new RegExp(before.body.content.last_name))
    assert.doesNotMatch(preview.body, /Usurpé/)
    assert.deepEqual((await owner.get(`/consultants/${consultantId}/cv`)).body, before.body)
    const skills = await database.pool.query(
      `SELECT 1 FROM skill WHERE name = 'Compétence jamais enregistrée'`,
    )
    assert.equal(skills.rowCount, 0)
    assert.equal((await sales.get(`/versions/${version.body.id}`)).body.outdated, false)
  })

  test('refuse sans droit d’écriture, sans session, et un contenu invalide', async () => {
    const consultantId = await insertConsultant(database, 'brouillon-refus@example.com')
    const path = `/consultants/${consultantId}/cv/preview`
    assert.equal((await api.post(path, { content: draft })).status, 401)
    assert.equal((await sales.post(path, { content: draft })).body.code, 'FORBIDDEN')
    assert.equal((await admin.post(path, {})).body.code, 'VALIDATION_ERROR')
    assert.equal(
      (await admin.post(path, { content: { ...draft, experiences: [{ company: '' }] } })).body.code,
      'VALIDATION_ERROR',
    )
    assert.equal(
      (await admin.post(path, { content: { ...draft, sectors: ['Spatial'] } })).body.code,
      'CV_SECTOR_UNKNOWN',
    )
  })
})

describe('aperçu d’une version en cours de saisie', () => {
  /** A version of a new consultant, with its stored content. */
  const newVersion = async (email: string) => {
    const consultantId = await insertConsultant(database, email)
    const created = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })
    return { consultantId, id: created.body.id as string, content: created.body.content }
  }

  test('rend les modifications envoyées sans rien écrire', async () => {
    const { id, content } = await newVersion('apercu-version@example.com')
    const before = await sales.get(`/versions/${id}`)

    const preview = await sales.post(`/versions/${id}/preview`, {
      content: { ...content, job_title: 'Titre en cours de saisie' },
      layout: { ...before.body.layout, anonymized: true },
    })

    assert.equal(preview.status, 200, JSON.stringify(preview.body))
    assert.match(preview.body, /Titre en cours de saisie/)
    assert.doesNotMatch(preview.body, new RegExp(content.last_name))
    assert.deepEqual((await sales.get(`/versions/${id}`)).body, before.body)
  })

  test('refuse sans session, un contenu invalide et un champ inconnu ; 404 si la version n’existe pas', async () => {
    const { id, content } = await newVersion('apercu-version-refus@example.com')
    const path = `/versions/${id}/preview`
    assert.equal((await api.post(path, {})).status, 401)
    assert.equal(
      (await sales.post(path, { content: { ...content, experiences: [{ company: '' }] } })).body
        .code,
      'VALIDATION_ERROR',
    )
    assert.equal((await sales.post(path, { name: 'Autre' })).body.code, 'VALIDATION_ERROR')
    const missing = await sales.post('/versions/00000000-0000-4000-8000-000000000000/preview', {})
    assert.equal(missing.body.code, 'VERSION_NOT_FOUND')
  })

  test('une version envoyée se prévisualise avec ses valeurs enregistrées', async () => {
    const { id, content } = await newVersion('apercu-version-envoyee@example.com')
    assert.equal((await sales.patch(`/versions/${id}`, { status: 'sent' })).status, 200)

    const preview = await sales.post(`/versions/${id}/preview`, {
      content: { ...content, job_title: 'Titre ignoré' },
    })

    assert.equal(preview.status, 200, JSON.stringify(preview.body))
    assert.doesNotMatch(preview.body, /Titre ignoré/)
  })
})

describe('CV maître confirmé à jour', () => {
  test('la confirmation est datée à part : ni la date de modification ni l’écart des versions ne bougent', async () => {
    const consultantId = await insertConsultant(database, 'confirme@example.com')
    await createAccount(database, 'confirme@example.com', ['consultant'], consultantId)
    const owner = await signIn(api, 'confirme@example.com')
    const path = `/consultants/${consultantId}/cv`
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })
    const before = (await owner.get(path)).body
    assert.equal(before.confirmed_at, null)

    const confirmed = await owner.post(`${path}/confirm`, { updated_at: before.updated_at })

    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body))
    assert.ok(Date.parse(confirmed.body.confirmed_at) >= Date.parse(before.updated_at))
    assert.deepEqual((await owner.get(path)).body, {
      ...before,
      confirmed_at: confirmed.body.confirmed_at,
    })
    assert.equal((await sales.get(`/versions/${version.body.id}`)).body.outdated, false)
    const listed = (await sales.get('/consultants')).body as {
      id: string
      cv_confirmed_at: string | null
      years_of_experience: number | null
    }[]
    const row = listed.find((c) => c.id === consultantId)
    assert.equal(row?.cv_confirmed_at, confirmed.body.confirmed_at)
    assert.equal(row?.years_of_experience, before.content.years_of_experience)
  })

  test('une modification après une confirmation redate le CV', async () => {
    const consultantId = await insertConsultant(database, 'confirme-modifie@example.com')
    const path = `/consultants/${consultantId}/cv`
    const before = (await admin.get(path)).body
    const read = { updated_at: before.updated_at }
    assert.equal((await admin.post(`${path}/confirm`, read)).status, 200)

    const saved = await admin.put(path, { content: { ...before.content, summary: 'Nouvelle.' } })

    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    assert.ok(Date.parse(saved.body.updated_at) > Date.parse(before.updated_at))
  })

  test('refuse de confirmer un CV modifié depuis qu’il a été lu', async () => {
    const consultantId = await insertConsultant(database, 'confirme-conflit@example.com')
    const path = `/consultants/${consultantId}/cv`
    const read = (await admin.get(path)).body
    const saved = await admin.put(path, { content: { ...read.content, summary: 'Par un autre.' } })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))

    const refused = await admin.post(`${path}/confirm`, { updated_at: read.updated_at })

    assert.equal(refused.status, 409, JSON.stringify(refused.body))
    assert.equal(refused.body.code, 'CV_CONFLICT')
    assert.equal((await admin.get(path)).body.confirmed_at, null)
    const retried = await admin.post(`${path}/confirm`, { updated_at: saved.body.updated_at })
    assert.equal(retried.status, 200, JSON.stringify(retried.body))
  })

  test('refuse une confirmation qui ne dit pas quel CV a été lu', async () => {
    const consultantId = await insertConsultant(database, 'confirme-sans-date@example.com')
    const path = `/consultants/${consultantId}/cv/confirm`
    for (const body of [{}, { updated_at: 'hier' }, { updated_at: 12 }])
      assert.equal(
        (await admin.post(path, body)).body.code,
        'VALIDATION_ERROR',
        JSON.stringify(body),
      )
  })

  test('refuse sans droit d’écriture, sans session et sur un consultant inconnu', async () => {
    const consultantId = await insertConsultant(database, 'confirme-refus@example.com')
    const path = `/consultants/${consultantId}/cv/confirm`
    const read = { updated_at: new Date().toISOString() }
    assert.equal((await api.post(path, read)).status, 401)
    assert.equal((await sales.post(path, read)).body.code, 'FORBIDDEN')
    assert.equal(
      (await admin.post('/consultants/00000000-0000-4000-8000-000000000000/cv/confirm', read)).body
        .code,
      'CONSULTANT_NOT_FOUND',
    )
  })
})

describe('secteur désactivé après coup', () => {
  test('il ne bloque ni l’aperçu ni l’enregistrement du CV qui le porte, mais ne s’ajoute pas ailleurs', async () => {
    await database.pool.query(`INSERT INTO sector (name_fr) VALUES ('Secteur retiré')`)
    const holderId = await insertConsultant(database, 'secteur-porte@example.com')
    const otherId = await insertConsultant(database, 'secteur-autre@example.com')
    const path = `/consultants/${holderId}/cv`
    const stored = (await admin.get(path)).body.content
    const content = { ...stored, sectors: ['Secteur retiré'] }
    assert.equal((await admin.put(path, { content })).status, 200)
    await database.pool.query(`UPDATE sector SET active = false WHERE name_fr = 'Secteur retiré'`)

    const preview = await admin.post(`${path}/preview`, { content })
    assert.equal(preview.status, 200, JSON.stringify(preview.body))
    const saved = await admin.put(path, { content: { ...content, summary: 'Toujours là.' } })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    assert.deepEqual(saved.body.content.sectors, ['Secteur retiré'])

    const elsewhere = { content: { ...content, sectors: ['Secteur retiré'] } }
    assert.equal(
      (await admin.put(`/consultants/${otherId}/cv`, elsewhere)).body.code,
      'CV_SECTOR_UNKNOWN',
    )
    assert.equal(
      (await admin.post(`/consultants/${otherId}/cv/preview`, elsewhere)).body.code,
      'CV_SECTOR_UNKNOWN',
    )
  })
})

describe('connexions à la base', () => {
  test('enregistrer le CV maître n’envoie jamais deux requêtes à la fois sur une connexion', async () => {
    const consultantId = await insertConsultant(database, 'sequentiel@example.com')
    const path = `/consultants/${consultantId}/cv`
    const stored = (await admin.get(path)).body.content
    const prototype = pg.Client.prototype as unknown as {
      query: (...args: unknown[]) => unknown
    }
    const original = prototype.query
    const overlapping: string[] = []
    prototype.query = function (this: { _getActiveQuery: () => unknown }, ...args: unknown[]) {
      if (this._getActiveQuery()) overlapping.push(String(args[0]).slice(0, 120))
      return original.apply(this, args)
    }
    try {
      const saved = await admin.put(path, { content: { ...stored, summary: 'En série.' } })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
    } finally {
      prototype.query = original
    }
    assert.deepEqual(overlapping, [])
  })
})

describe('lien personnel du client', () => {
  test('5 mots de passe faux bloquent le lien pour l’adresse qui les fait, seulement', async () => {
    const { links } = await shareNewVersion('blocage')
    const [link, other] = links
    assert.ok(link && other)
    const from = '192.0.2.30'
    const statuses: number[] = []
    for (let i = 0; i < 5; i++) statuses.push((await unlock(link.path, 'faux', from)).status)
    assert.deepEqual(statuses, [401, 401, 401, 401, 401])
    assert.equal((await unlock(link.path, link.password, from)).status, 429)
    // The rightful recipient, from another address, still opens the link.
    assert.equal((await unlock(link.path, link.password, '192.0.2.31')).status, 303)
    // The other recipient of the same share keeps their own counter, even from that address.
    assert.equal((await unlock(other.path, other.password, from)).status, 303)
  })

  test('au-delà de 60 pages publiques en 15 minutes, l’adresse reçoit une page française en 429', async () => {
    const from = '192.0.2.40'
    /** Public page requested from that single address. */
    const page = () => visit(`/p/${'x'.repeat(43)}`, { headers: { 'x-forwarded-for': from } })
    for (let i = 0; i < 60; i++) assert.equal((await page()).status, 404)
    const limited = await page()
    assert.equal(limited.status, 429)
    assert.match(limited.headers.get('content-type') ?? '', /text\/html/)
    assert.match(limited.headers.get('x-robots-tag') ?? '', /noindex/)
    assert.match(await limited.text(), /<html lang="fr-FR">[\s\S]*Trop de demandes/)
  })

  test(`un partage compte au plus ${MAX_SHARE_RECIPIENTS} destinataires`, async () => {
    const consultantId = await insertConsultant(database, 'nombre@example.com')
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO' })
    /** Request body with `count` recipients. */
    const share = (count: number) => ({
      recipients: Array.from({ length: count }, (_, i) => ({
        name: `Client ${i}`,
        email: `client-${i}@client.example`,
      })),
    })
    const tooMany = await sales.post(
      `/versions/${version.body.id}/shares`,
      share(MAX_SHARE_RECIPIENTS + 1),
    )
    assert.equal(tooMany.body.code, 'VALIDATION_ERROR')
    const max = await sales.post(`/versions/${version.body.id}/shares`, share(MAX_SHARE_RECIPIENTS))
    assert.equal(max.status, 201, JSON.stringify(max.body))
  })

  test('l’accès d’un appareil ne vaut que pour son destinataire', async () => {
    const { links } = await shareNewVersion('appareil')
    const [alex, sam] = links
    assert.ok(alex && sam)
    const alexCookie = cookieOf(await unlock(alex.path, alex.password))
    const alexToken = alexCookie.split('=')[1] ?? ''
    const forged = `cvip_share_${sam.id}=${alexToken}`
    const page = await visit(sam.path, { headers: { cookie: forged } })
    assert.equal(page.status, 200)
    assert.doesNotMatch(await page.text(), /Alex Client|Sam Client/)
    assert.equal((await visit(`${sam.path}/pdf`, { headers: { cookie: forged } })).status, 403)
  })

  test('un cookie mal formé laisse simplement le formulaire du mot de passe', async () => {
    const { links } = await shareNewVersion('cookie')
    const [link] = links
    assert.ok(link)
    const page = await visit(link.path, { headers: { cookie: `cvip_share_${link.id}=%E0` } })
    assert.equal(page.status, 200)
    assert.match(await page.text(), /mot de passe/i)
  })

  test('sans téléchargement autorisé, ni lien ni PDF', async () => {
    const { links } = await shareNewVersion('sans-pdf', { allow_download: false })
    const [link] = links
    assert.ok(link)
    const unlocked = await unlock(link.path, link.password)
    const cookie = cookieOf(unlocked)
    assert.match(unlocked.headers.get('set-cookie') ?? '', /HttpOnly/i)
    assert.match(unlocked.headers.get('set-cookie') ?? '', /Expires=/i)
    const page = await (await visit(link.path, { headers: { cookie } })).text()
    assert.match(page, /Alex Client/)
    assert.doesNotMatch(page, /\/pdf/)
    const pdf = await visit(`${link.path}/pdf`, { headers: { cookie } })
    assert.equal(pdf.status, 403)
    assert.match(pdf.headers.get('content-type') ?? '', /html/)
  })

  test('un lien expiré, ou un partage révoqué, n’est plus disponible', async () => {
    const expired = await shareNewVersion('expire')
    await database.pool.query(
      `UPDATE share_link SET expires_at = now() - interval '1 second'
       WHERE id = (SELECT link_id FROM share_recipient WHERE id = $1)`,
      [expired.links[0]?.id],
    )
    assert.equal((await visit(expired.links[0]?.path ?? '')).status, 404)

    const revoked = await shareNewVersion('revoque')
    const [share] = (await sales.get(`/versions/${revoked.versionId}/shares`)).body
    assert.equal((await sales.post(`/shares/${share.id}/revoke`)).status, 204)
    for (const link of revoked.links) assert.equal((await visit(link.path)).status, 404)
    assert.equal((await sales.post(`/shares/${share.id}/revoke`)).body.code, 'SHARE_NOT_FOUND')
  })

  test('la page d’un CV partagé bien rempli est servie en moins de 2 s', async () => {
    const consultantId = await insertConsultant(database, 'delai@example.com')
    const experiences = Array.from({ length: 15 }, (_, i) => ({
      company: `Client fictif ${i + 1}`,
      title: `Mission ${i + 1}`,
      start_date: `${2005 + i}-01-01`,
      end_date: `${2005 + i}-12-31`,
      description: '- Conception et développement\n- **Accompagnement** de l’équipe\n'.repeat(10),
      skills: [],
    }))
    const saved = await admin.put(`/consultants/${consultantId}/cv`, {
      content: { summary: 'Synthèse', interests: '', skills: [], experiences, sectors: [] },
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.body))
    const version = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO délai' })
    const issued = await sales.post(`/versions/${version.body.id}/shares`, {
      recipients: [{ name: 'Alex Client', email: 'alex-delai@client.example' }],
    })
    assert.equal(issued.status, 201, JSON.stringify(issued.body))
    const [link] = issued.body.recipients as { path: string; password: string }[]
    assert.ok(link)
    const cookie = cookieOf(await unlock(link.path, link.password))

    const start = performance.now()
    const page = await visit(link.path, { headers: { cookie } })
    const html = await page.text()
    const elapsed = performance.now() - start

    assert.equal(page.status, 200)
    assert.match(html, /Mission 15/)
    assert.ok(elapsed < 2000, `page servie en ${Math.round(elapsed)} ms`)
  })

  test('un jeton mal formé ou inconnu répond la page indisponible', async () => {
    assert.equal((await visit('/p/court')).status, 404)
    assert.equal((await visit(`/p/${'a'.repeat(43)}`)).status, 404)
  })
})

describe('version envoyée ou archivée', () => {
  test('le contenu et la mise en page sont figés ; le nom et l’archivage restent permis', async () => {
    const { versionId } = await shareNewVersion('verrou-patch')
    const path = `/versions/${versionId}`
    const before = (await sales.get(path)).body
    assert.equal(before.status, 'sent')

    for (const body of [
      { content: before.content },
      { layout: before.layout },
      { name: 'Autre nom', content: before.content },
      { status: 'draft' },
      { status: 'ready' },
    ]) {
      const refused = await sales.patch(path, body)
      assert.equal(refused.status, 409, JSON.stringify(body))
      assert.equal(refused.body.code, 'VERSION_LOCKED', JSON.stringify(body))
    }
    // Refused as a whole: the name sent with the content was not applied either.
    assert.deepEqual((await sales.get(path)).body, before)

    const renamed = await sales.patch(path, { name: 'Renommée', status: 'sent' })
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body))
    assert.equal(renamed.body.name, 'Renommée')
    assert.deepEqual(renamed.body.content, before.content)

    // The validation and the rights come before the lock.
    assert.equal((await sales.patch(path, { status: 'publiée' })).body.code, 'VALIDATION_ERROR')
    assert.equal(
      (await sales.patch(`/versions/${crypto.randomUUID()}`, { content: before.content })).body
        .code,
      'VERSION_NOT_FOUND',
    )
    await createAccount(database, 'manager-verrou@example.com', ['manager'])
    const manager = await signIn(api, 'manager-verrou@example.com')
    assert.equal((await manager.patch(path, { content: before.content })).body.code, 'FORBIDDEN')
  })

  test('une version envoyée se partage à d’autres destinataires et ses liens se révoquent', async () => {
    const { versionId, links } = await shareNewVersion('verrou-envoyee')
    const more = await sales.post(`/versions/${versionId}/shares`, {
      recipients: [{ name: 'Robin Client', email: 'robin-verrou-envoyee@client.example' }],
    })
    assert.equal(more.status, 201, JSON.stringify(more.body))
    assert.equal((await sales.get(`/versions/${versionId}`)).body.status, 'sent')

    const [first] = links
    assert.equal((await sales.post(`/share-recipients/${first?.id}/revoke`)).status, 204)
    assert.equal((await visit(first?.path ?? '')).status, 404)
    const [robin] = more.body.recipients as { path: string }[]
    assert.equal((await visit(robin?.path ?? '')).status, 200)
  })

  test('archiver révoque les partages et les destinataires actifs, sans toucher aux révocations passées', async () => {
    const { versionId, links } = await shareNewVersion('verrou-archive')
    const second = await sales.post(`/versions/${versionId}/shares`, {
      recipients: [{ name: 'Robin Client', email: 'robin-verrou-archive@client.example' }],
    })
    assert.equal(second.status, 201, JSON.stringify(second.body))
    const [alex, sam] = links
    assert.ok(alex && sam)
    assert.equal((await sales.post(`/share-recipients/${alex.id}/revoke`)).status, 204)
    const revokedBefore = await database.pool.query<{ revoked_at: Date }>(
      'SELECT revoked_at FROM share_recipient WHERE id = $1',
      [alex.id],
    )

    const archived = await sales.patch(`/versions/${versionId}`, { status: 'archived' })
    assert.equal(archived.status, 200, JSON.stringify(archived.body))
    assert.equal(archived.body.status, 'archived')

    const open = await database.pool.query<{ links: number; recipients: number }>(
      `SELECT (SELECT count(*) FROM share_link WHERE version_id = $1 AND revoked_at IS NULL)::int AS links,
              (SELECT count(*) FROM share_recipient r JOIN share_link l ON l.id = r.link_id
                WHERE l.version_id = $1 AND r.revoked_at IS NULL)::int AS recipients`,
      [versionId],
    )
    assert.deepEqual(open.rows[0], { links: 0, recipients: 0 })
    const revokedAfter = await database.pool.query<{ revoked_at: Date }>(
      'SELECT revoked_at FROM share_recipient WHERE id = $1',
      [alex.id],
    )
    assert.deepEqual(revokedAfter.rows[0], revokedBefore.rows[0])
    const listed = (await sales.get(`/versions/${versionId}/shares`)).body as {
      revoked_at: string | null
      recipients: { revoked_at: string | null }[]
    }[]
    assert.equal(listed.length, 2)
    for (const share of listed) {
      assert.ok(share.revoked_at)
      for (const recipient of share.recipients) assert.ok(recipient.revoked_at)
    }

    for (const path of [
      sam.path,
      ...(second.body.recipients as { path: string }[]).map((r) => r.path),
    ]) {
      const page = await visit(path)
      assert.equal(page.status, 404)
      assert.match(await page.text(), /n’est plus disponible/)
    }
    assert.equal((await unlock(sam.path, sam.password)).status, 404)
  })

  test('une version archivée se renomme seulement et ne se partage plus', async () => {
    const { versionId } = await shareNewVersion('verrou-archivee')
    const path = `/versions/${versionId}`
    await sales.patch(path, { status: 'archived' })
    const before = (await sales.get(path)).body

    for (const body of [
      { content: before.content },
      { layout: before.layout },
      { status: 'sent' },
      { status: 'draft' },
    ]) {
      const refused = await sales.patch(path, body)
      assert.equal(refused.status, 409, JSON.stringify(body))
      assert.equal(refused.body.code, 'VERSION_LOCKED', JSON.stringify(body))
    }
    const renamed = await sales.patch(path, { name: 'Archivée et renommée', status: 'archived' })
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body))

    const shared = await sales.post(`${path}/shares`, {
      recipients: [{ name: 'Robin Client', email: 'robin-verrou-archivee@client.example' }],
    })
    assert.equal(shared.status, 409)
    assert.equal(shared.body.code, 'VERSION_LOCKED')
    const stored = await database.pool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM share_recipient WHERE email = 'robin-verrou-archivee@client.example'`,
    )
    assert.equal(stored.rows[0]?.count, 0)
    assert.equal((await sales.post(`${path}/resync`, { take: [] })).body.code, 'VERSION_LOCKED')
  })

  test('archiver un brouillon, ou dupliquer une version archivée, donne une copie en brouillon', async () => {
    const consultantId = await insertConsultant(database, 'verrou-copie@example.com')
    const created = await sales.post(`/consultants/${consultantId}/versions`, { name: 'AO copie' })
    const path = `/versions/${created.body.id}`
    assert.equal((await sales.patch(path, { status: 'archived' })).status, 200)

    const copy = await sales.post(`${path}/duplicate`)
    assert.equal(copy.status, 201, JSON.stringify(copy.body))
    assert.equal(copy.body.status, 'draft')
    const edited = await sales.patch(`/versions/${copy.body.id}`, { content: copy.body.content })
    assert.equal(edited.status, 200, JSON.stringify(edited.body))
  })

  test('une version archivée se supprime avec ses partages et leurs consultations', async () => {
    const { versionId, links } = await shareNewVersion('suppression')
    const path = `/versions/${versionId}`
    const [link] = links
    assert.ok(link)
    const cookie = cookieOf(await unlock(link.path, link.password))
    assert.equal((await visit(link.path, { headers: { cookie } })).status, 200)
    await unlock(link.path, 'faux')

    const early = await sales.delete(path)
    assert.equal(early.status, 409)
    assert.equal(early.body.code, 'VERSION_NOT_ARCHIVED')
    await sales.patch(path, { status: 'archived' })
    assert.equal((await api.delete(path)).status, 401)
    const hr = await createAccount(database, 'rh-suppression@example.com', ['hr'])
    assert.ok(hr)
    const forbidden = await (await signIn(api, 'rh-suppression@example.com')).delete(path)
    assert.equal(forbidden.body.code, 'FORBIDDEN')

    assert.equal((await sales.delete(path)).status, 204)
    assert.equal((await sales.get(path)).body.code, 'VERSION_NOT_FOUND')
    assert.equal((await sales.delete(path)).body.code, 'VERSION_NOT_FOUND')
    assert.equal((await visit(link.path)).status, 404)
    const left = await database.pool.query(
      `SELECT 1 FROM share_recipient WHERE id = $1
       UNION ALL SELECT 1 FROM share_view WHERE recipient_id = $1
       UNION ALL SELECT 1 FROM share_attempt WHERE recipient_id = $1`,
      [link.id],
    )
    assert.equal(left.rowCount, 0)
  })

  test('un lien resté actif sur une version archivée avant la règle répond « n’est plus disponible »', async () => {
    const { versionId, links } = await shareNewVersion('verrou-ancien')
    await database.pool.query(`UPDATE cv_version SET status = 'archived' WHERE id = $1`, [
      versionId,
    ])
    const page = await visit(links[0]?.path ?? '')
    assert.equal(page.status, 404)
    assert.match(await page.text(), /n’est plus disponible/)
  })
})

/** Login request seen as a browser would send it, `Sec-Fetch-Site` included when given. */
function rawLogin(email: string, site?: string): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': uniqueClientAddress(),
  }
  if (site) headers['sec-fetch-site'] = site
  return fetch(`${server.baseUrl}/auth/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, password: TEST_PASSWORD }),
  })
}

/** Cookie header of a fresh session. */
async function sessionCookieOf(email: string): Promise<string | undefined> {
  const res = await api.post('/auth/login', { email, password: TEST_PASSWORD })
  return res.session ? `cvip_session=${res.session}` : undefined
}
