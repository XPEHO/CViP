import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CV_SECTION_IDS,
  MAX_FEATURED_CATEGORIES,
  MAX_FEATURED_SKILLS,
} from 'cvip_cv_render/document'
import { fakeReq } from '../test-utils/http.ts'
import { ApiError } from '../utils/api-error.ts'
import {
  getShareRequest,
  getVersionUpdate,
  MAX_SHARE_RECIPIENTS,
  parseCvContent,
  parseVersionContent,
  parseCvLayout,
  toCvContentResponse,
  toCvLayoutResponse,
} from './cv.mapper.ts'

const isValidation = (err: unknown) => err instanceof ApiError && err.code === 'VALIDATION_ERROR'

/** Minimal valid content with one experience. */
const body = (overrides: Record<string, unknown> = {}) => ({
  summary: '  Développeuse **Vue**  ',
  skills: [
    { name: 'Vue.js', level: 5, years: 6, hidden: false, featured: false },
    { name: 'Node.js', level: 4, years: 3, featured: true },
  ],
  languages: [{ code: 'en', level: 'C1' }],
  experiences: [
    {
      company: 'Client fictif',
      title: 'Lead',
      start_date: '2024-01-01',
      skills: ['Vue.js'],
      hidden: true,
    },
  ],
  ...overrides,
})

test('parseCvContent lit le snake_case, coupe les blancs, ignore la photo et omet hidden et featured à false', () => {
  const content = parseCvContent({ ...body(), photo_url: 'https://tracker.example/x.png' })
  assert.equal(content.summary, 'Développeuse **Vue**')
  assert.equal(content.photoUrl, null)
  assert.deepEqual(content.skills, [
    { name: 'Vue.js', category: null, level: 5, years: 6 },
    { name: 'Node.js', category: null, level: 4, years: 3, featured: true },
  ])
  assert.equal(content.experiences[0]?.startDate, '2024-01-01')
  assert.equal(content.experiences[0]?.kind, 'mission')
  assert.equal(content.aiExpertise, '')
  assert.equal(content.experiences[0]?.hidden, true)
  assert.deepEqual(content.sectors, [])
})

test('parseCvContent refuse le HTML, une date ou un niveau invalides et une expérience sans début', () => {
  for (const invalid of [
    { summary: 'Bonjour <script>alert(1)</script>' },
    { experiences: [{ company: 'A', title: 'B', start_date: '2024-13-45' }] },
    { experiences: [{ company: 'A', title: 'B' }] },
    { skills: [{ name: 'Vue.js', level: 6 }] },
    { languages: [{ code: 'english', level: 'C1' }] },
    { languages: [{ code: 'en', level: 'C3' }] },
    { sectors: Array.from({ length: 101 }, (_, i) => `Secteur ${i}`) },
    { certifications: [{ title: 'C', obtained_on: '2024-03-01', expires_on: '2024-02-29' }] },
    { experiences: [{ company: 'A', title: 'B', start_date: '2024-01-01', kind: 'stage' }] },
    { ai_expertise: 'Usage de <b>Copilot</b>' },
  ]) {
    assert.throws(() => parseCvContent(body(invalid)), isValidation, JSON.stringify(invalid))
  }
})

test('parseCvContent ne garde pas en avant une compétence masquée', () => {
  const content = parseCvContent(
    body({ skills: [{ name: 'Vue.js', level: 5, years: 6, hidden: true, featured: true }] }),
  )
  assert.deepEqual(content.skills, [
    { name: 'Vue.js', category: null, level: 5, years: 6, hidden: true },
  ])
})

test(`parseVersionContent refuse plus de ${MAX_FEATURED_SKILLS} compétences en avant`, () => {
  /** Skills put forward, plus one hidden that does not count. */
  const skills = (count: number) => [
    ...Array.from({ length: count }, (_, i) => ({ name: `S${i}`, featured: true })),
    { name: 'Masquée', hidden: true, featured: true },
  ]
  assert.equal(parseVersionContent(body({ skills: skills(MAX_FEATURED_SKILLS) })).skills.length, 6)
  assert.throws(
    () => parseVersionContent(body({ skills: skills(MAX_FEATURED_SKILLS + 1) })),
    (err: unknown) => isValidation(err) && /au plus 5 compétences mises en avant/.test(String(err)),
  )
})

test('parseCvContent ne limite pas les compétences en avant : la limite ne vaut que pour une version', () => {
  const skills = Array.from({ length: MAX_FEATURED_SKILLS + 1 }, (_, i) => ({
    name: `S${i}`,
    featured: true,
  }))
  assert.equal(parseCvContent(body({ skills })).skills.length, MAX_FEATURED_SKILLS + 1)
})

test('parseCvContent accepte une certification qui expire le jour même de son obtention', () => {
  const certifications = [{ title: 'C', obtained_on: '2024-03-01', expires_on: '2024-03-01' }]
  assert.equal(parseCvContent(body({ certifications })).certifications[0]?.expiresOn, '2024-03-01')
})

test('toCvContentResponse renvoie le contenu lu par parseCvContent', () => {
  const certifications = [
    { title: 'Certif', organization: null, obtained_on: '2024-03-01', expires_on: null },
  ]
  const response = toCvContentResponse(
    parseCvContent(
      body({
        certifications,
        ai_expertise: 'Revue de code assistée',
        skills: [{ name: 'Node.js', category: 'Back-end', level: 4, years: 3, featured: true }],
        experiences: [
          { kind: 'previous', company: 'A', title: 'B', start_date: '2024-01-01', hidden: true },
        ],
      }),
    ),
  )
  assert.deepEqual(response.certifications, certifications)
  assert.equal(response.ai_expertise, 'Revue de code assistée')
  assert.equal(response.experiences[0]?.kind, 'previous')
  assert.equal(response.experiences[0]?.start_date, '2024-01-01')
  assert.equal(response.experiences[0]?.hidden, true)
  assert.deepEqual(response.skills[0], {
    name: 'Node.js',
    category: 'Back-end',
    level: 4,
    years: 3,
    featured: true,
  })
})

test('parseCvLayout complète l’ordre avec les rubriques oubliées et dédoublonne', () => {
  const layout = parseCvLayout({
    order: ['skills', 'summary', 'skills'],
    hidden: ['interests'],
    anonymized: true,
  })
  assert.deepEqual(layout.order.slice(0, 2), ['skills', 'summary'])
  assert.deepEqual([...layout.order].sort(), [...CV_SECTION_IDS].sort())
  assert.deepEqual(layout.hidden, ['interests'])
  assert.equal(layout.anonymized, true)
  assert.equal(parseCvLayout({ anonymized: 'true' }).anonymized, false)
  assert.throws(() => parseCvLayout({ order: ['photo'] }), isValidation)
})

test(`parseCvLayout garde au plus ${MAX_FEATURED_CATEGORIES} catégories mises en avant, sans doublon`, () => {
  const layout = parseCvLayout({ featured_categories: ['DevOps', ' DevOps ', 'Cloud'] })
  assert.deepEqual(layout.featuredCategories, ['DevOps', 'Cloud'])
  assert.deepEqual(parseCvLayout({}).featuredCategories, [])
  assert.deepEqual(toCvLayoutResponse(layout).featured_categories, ['DevOps', 'Cloud'])
  assert.throws(
    () => parseCvLayout({ featured_categories: ['A', 'B', 'C', 'D'] }),
    (err: unknown) => isValidation(err) && /au plus 3 catégories/.test(String(err)),
  )
})

test('getVersionUpdate refuse un champ inconnu et un statut invalide', () => {
  assert.deepEqual(getVersionUpdate(fakeReq({ body: { name: ' AO ', status: 'ready' } })), {
    name: 'AO',
    status: 'ready',
  })
  assert.throws(() => getVersionUpdate(fakeReq({ body: { consultant_id: 'x' } })), isValidation)
  assert.throws(() => getVersionUpdate(fakeReq({ body: { status: 'published' } })), isValidation)
})

test('getShareRequest : 30 jours par défaut, 90 au plus, téléchargement explicite', () => {
  const recipient = { name: 'Alex Client', email: 'alex@client.example' }
  assert.deepEqual(getShareRequest(fakeReq({ body: { recipients: [recipient] } })), {
    recipients: [recipient],
    expiresInDays: 30,
    allowDownload: false,
  })
  assert.equal(
    getShareRequest(fakeReq({ body: { recipients: [recipient], allow_download: 'yes' } }))
      .allowDownload,
    false,
  )
  for (const invalid of [
    { recipients: [] },
    { recipients: [recipient], expires_in_days: 91 },
    { recipients: [{ name: 'Alex', email: 'pas-un-email' }] },
    { recipients: Array.from({ length: MAX_SHARE_RECIPIENTS + 1 }, () => recipient) },
  ]) {
    assert.throws(
      () => getShareRequest(fakeReq({ body: invalid })),
      isValidation,
      JSON.stringify(invalid),
    )
  }
})

test('parseCvContent garde la marque « clé » et omet key à false', () => {
  const content = parseCvContent(
    body({
      skills: [
        { name: 'Vue.js', key: true },
        { name: 'Node.js', key: false },
      ],
    }),
  )
  assert.deepEqual(
    content.skills.map((skill) => skill.key),
    [true, undefined],
  )
})

test('parseCvContent refuse plus de 5 compétences clés', () => {
  const skills = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ name: `Compétence ${i}`, key: true }))
  assert.equal(parseCvContent(body({ skills: skills(5) })).skills.length, 5)
  assert.throws(() => parseCvContent(body({ skills: skills(6) })), isValidation)
})
