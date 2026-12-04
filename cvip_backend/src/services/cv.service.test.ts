import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { CvContent, CvLayout } from 'cvip_cv_render/document'
import type { UserRole } from '../entities/roles.ts'
import type { CvVersion } from '../entities/CvVersion.ts'
import type { ShareLink, ShareRecipient } from '../entities/Share.ts'
import type { CvRepository } from '../repositories/cv.repository.ts'
import type { RecipientAccess, VersionRepository } from '../repositories/version.repository.ts'
import { ForbiddenError } from './auth.errors.ts'
import type { AuthUser } from './auth.service.ts'
import { UnknownSectorError } from './cv.errors.ts'
import { createCvService } from './cv.service.ts'
import type { CvRendering } from './cv.service.ts'

const NOW = new Date('2026-06-01T10:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000
const LAYOUT: CvLayout = { order: ['summary'], hidden: [], anonymized: false }

/** Master CV content with the given skills and sectors. */
const content = (skills: string[] = [], sectors: string[] = []) =>
  ({
    firstName: 'Camille',
    lastName: 'Exemple',
    skills: skills.map((name) => ({ name })),
    experiences: [],
    sectors,
  }) as unknown as CvContent

/** Signed-in user; a consultant is linked to the consultant record `c1`. */
const userWith = (roles: UserRole[], consultantId: string | null = null): AuthUser => ({
  id: `user-${roles.join('-')}`,
  email: 'user@example.com',
  roles,
  consultantId,
  mustChangePassword: false,
})

const version = {
  id: 'v1',
  consultantId: 'c1',
  name: 'AO',
  content: content(),
  layout: LAYOUT,
} as CvVersion

/** Access through a personal link, valid by default. */
const access = (
  link: Partial<ShareLink> = {},
  recipient: Partial<ShareRecipient> = {},
): RecipientAccess => ({
  recipient: {
    id: 'r1',
    name: 'Alex Client',
    revokedAt: null,
    passwordHash: 'hash:secret',
    ...recipient,
  } as RecipientAccess['recipient'],
  link: {
    expiresAt: new Date(NOW.getTime() + DAY_MS),
    revokedAt: null,
    allowDownload: false,
    ...link,
  } as ShareLink,
  version,
})

/**
 * Service over fakes; `sectors` are the known sector names, `locked` refuses every password attempt and
 * `stored` is the access found for the token `valid`.
 */
const setup = (
  options: { sectors?: string[]; locked?: boolean; stored?: RecipientAccess } = {},
) => {
  const calls = {
    saved: [] as unknown[],
    created: [] as unknown[],
    shares: [] as unknown[],
    views: [] as unknown[],
    pages: [] as unknown[],
  }
  const cvs = {
    listConsultants: async () => [],
    load: async () => ({ content: content(), updatedAt: NOW }),
    findUpdatedAt: async () => NOW,
    save: async (_id: string, _content: CvContent, references: unknown) => {
      calls.saved.push(references)
      return true
    },
    findSectorIds: async () =>
      new Map((options.sectors ?? []).map((name) => [name.toLowerCase(), `id-${name}`])),
  } as unknown as CvRepository
  const versions = {
    findById: async () => version,
    create: async (values: unknown) => {
      calls.created.push(values)
      return version
    },
    createShare: async (link: unknown, recipients: { name: string }[]) => {
      calls.shares.push({ link, recipients })
      return { link, recipients: recipients.map((r, i) => ({ id: `r${i}`, name: r.name })) }
    },
    findRecipientByTokenHash: async (hash: string) =>
      hash === 'sha:valid' ? (options.stored ?? access()) : null,
    reservePasswordAttempt: async () => !options.locked,
    recordPasswordSuccess: async () => undefined,
    recordView: async (recipientId: string, downloaded: boolean) => {
      calls.views.push({ recipientId, downloaded })
    },
  } as unknown as VersionRepository
  const rendering: CvRendering = {
    defaultLayout: LAYOUT,
    page: async (_document, options) => {
      calls.pages.push(options)
      return '<html>'
    },
    pdf: async () => new Uint8Array([1]),
    passwordPage: async () => '<form>',
  }
  let tokens = 0
  const service = createCvService(cvs, versions, {
    resolveSkill: async (name) => `skill-${name}`,
    rendering,
    crypto: {
      generateToken: () => `token${++tokens}`,
      generatePassword: () => `password${tokens}`,
      fingerprint: (token) => `sha:${token}`,
      hashPassword: async (password) => `hash:${password}`,
      verifyPassword: async (password, hash) => hash === `hash:${password}`,
      signDevice: (recipientId) => ({ token: `device:${recipientId}`, expiresAt: NOW }),
      readDevice: (token) => token.replace('device:', ''),
    },
    now: () => NOW,
  })
  return { service, calls }
}

describe('droits sur les CV', () => {
  test('un consultant ne lit que son propre CV, les commerciaux lisent tous les CV', async () => {
    const { service } = setup()
    await service.getMasterCv(userWith(['consultant'], 'c1'), 'c1')
    await assert.rejects(service.getMasterCv(userWith(['consultant'], 'c2'), 'c1'), ForbiddenError)
    await service.getMasterCv(userWith(['commercial']), 'c1')
    await assert.rejects(service.listConsultants(userWith(['consultant'], 'c1')), ForbiddenError)
  })

  test('le CV maître se modifie par son consultant ou un administrateur, jamais par un commercial', async () => {
    const { service } = setup()
    await service.saveMasterCv(userWith(['consultant'], 'c1'), 'c1', content())
    await service.saveMasterCv(userWith(['admin']), 'c1', content())
    await assert.rejects(
      service.saveMasterCv(userWith(['commercial']), 'c1', content()),
      ForbiddenError,
    )
  })

  test('seuls les commerciaux et l’administrateur créent une version', async () => {
    const { service, calls } = setup()
    await assert.rejects(
      service.createVersion(userWith(['consultant'], 'c1'), 'c1', 'AO'),
      ForbiddenError,
    )
    await assert.rejects(service.createVersion(userWith(['hr']), 'c1', 'AO'), ForbiddenError)
    await service.createVersion(userWith(['commercial']), 'c1', 'AO')
    assert.equal(calls.created.length, 1)
  })

  test('le consultant voit les partages de son CV mais ne les révoque pas', async () => {
    const { service } = setup()
    await assert.rejects(service.revokeShare(userWith(['consultant'], 'c1'), 's1'), ForbiddenError)
  })
})

describe('enregistrement du CV maître', () => {
  test('les compétences sont résolues dans le référentiel et les secteurs reconnus sans casse', async () => {
    const { service, calls } = setup({ sectors: ['Banque'] })
    await service.saveMasterCv(userWith(['admin']), 'c1', content(['Vue.js'], ['banque']))
    assert.deepEqual(calls.saved, [
      { skillIds: new Map([['Vue.js', 'skill-Vue.js']]), sectorIds: ['id-Banque'] },
    ])
  })

  test('un secteur inconnu est refusé sans rien enregistrer', async () => {
    const { service, calls } = setup({ sectors: ['Banque'] })
    await assert.rejects(
      service.saveMasterCv(userWith(['admin']), 'c1', content([], ['Spatial'])),
      UnknownSectorError,
    )
    assert.deepEqual(calls.saved, [])
  })
})

describe('partage', () => {
  test('chaque destinataire reçoit son jeton et son mot de passe ; seules leurs empreintes sont stockées', async () => {
    const { service, calls } = setup()
    const issued = await service.createShare(userWith(['commercial']), 'v1', {
      recipients: [
        { name: 'Alex', email: 'alex@client.example' },
        { name: 'Sam', email: 'sam@client.example' },
      ],
      expiresInDays: 30,
      allowDownload: true,
    })
    assert.equal(issued.expiresAt.getTime(), NOW.getTime() + 30 * DAY_MS)
    assert.deepEqual(
      issued.recipients.map((r) => [r.recipient.name, r.token, r.password]),
      [
        ['Alex', 'token1', 'password1'],
        ['Sam', 'token2', 'password2'],
      ],
    )
    const stored = (calls.shares[0] as { recipients: Record<string, string>[] }).recipients
    assert.deepEqual(
      stored.map((r) => [r.tokenHash, r.passwordHash]),
      [
        ['sha:token1', 'hash:password1'],
        ['sha:token2', 'hash:password2'],
      ],
    )
  })

  test('un lien révoqué, échu ou dont le destinataire est révoqué ne s’ouvre plus', async () => {
    const { service } = setup()
    assert.ok(await service.openShare('valid'))
    assert.equal(await service.openShare('inconnu'), null)
    for (const blocked of [
      access({ expiresAt: NOW }),
      access({ revokedAt: NOW }),
      access({}, { revokedAt: NOW }),
    ]) {
      assert.equal(await setup({ stored: blocked }).service.openShare('valid'), null)
    }
  })

  test('mot de passe : verrouillé, faux, puis juste avec la preuve d’appareil', async () => {
    assert.deepEqual(
      await setup({ locked: true }).service.checkSharePassword(access(), 'secret', '192.0.2.1'),
      {
        result: 'locked',
      },
    )
    const { service } = setup()
    assert.deepEqual(await service.checkSharePassword(access(), 'faux', '192.0.2.1'), {
      result: 'wrong',
    })
    const ok = await service.checkSharePassword(access(), 'secret', '192.0.2.1')
    assert.equal(ok.result, 'ok')
    assert.equal(service.isUnlocked(access(), 'device:r1'), true)
    assert.equal(service.isUnlocked(access(), 'device:autre'), false)
    assert.equal(service.isUnlocked(access(), undefined), false)
  })

  test('la page partagée trace la consultation et nomme le destinataire ; le téléchargement suit le partage', async () => {
    const { service, calls } = setup()
    await service.renderShared(access(), { downloadUrl: 'x/pdf', userAgent: null })
    await service.renderShared(access({ allowDownload: true }), {
      downloadUrl: 'x/pdf',
      userAgent: null,
    })
    const [closed, open] = calls.pages as { notice: string; downloadUrl?: string }[]
    assert.match(closed?.notice ?? '', /Destinataire : Alex Client\./)
    assert.equal(closed?.downloadUrl, undefined)
    assert.equal(open?.downloadUrl, 'x/pdf')

    await assert.rejects(service.sharedPdf(access(), null), ForbiddenError)
    await service.sharedPdf(access({ allowDownload: true }), null)
    assert.deepEqual(calls.views, [
      { recipientId: 'r1', downloaded: false },
      { recipientId: 'r1', downloaded: false },
      { recipientId: 'r1', downloaded: true },
    ])
  })
})
