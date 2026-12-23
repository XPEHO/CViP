import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { CvContent, CvLayout } from 'cvip_cv_render/document'
import type { CvVersion } from '../entities/CvVersion.ts'
import type { UserRole } from '../entities/roles.ts'
import type { ShareLink, ShareRecipient } from '../entities/Share.ts'
import type {
  PendingAccessRequest,
  RecipientAccess,
  ShareFilter,
  ShareRepository,
  ShareWriteGuards,
} from '../repositories/share.repository.ts'
import type { VersionGuard } from '../repositories/version-lock.ts'
import type { VersionRepository } from '../repositories/version.repository.ts'
import { ForbiddenError } from './auth.errors.ts'
import type { AuthUser } from './auth.service.ts'
import {
  AccessRequestNotFoundError,
  ConsultantInactiveError,
  InvalidShareExpiryError,
  ShareEndedError,
  ShareFullError,
  VersionLockedError,
} from './cv.errors.ts'
import { createShareService, MAX_SHARE_RECIPIENTS } from './share.service.ts'

const NOW = new Date('2026-06-01T10:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000

/** Date in this number of days. */
const inDays = (days: number) => new Date(NOW.getTime() + days * DAY_MS)

/** Signed-in user; a consultant is linked to a consultant record. */
const userWith = (roles: UserRole[], consultantId: string | null = null): AuthUser => ({
  id: `user-${roles.join('-')}`,
  email: 'user@example.com',
  name: null,
  roles,
  consultantId,
  mustChangePassword: false,
})
const commercial = userWith(['commercial'])

/** Version of the consultant `c1` in this status. */
const version = (status: CvVersion['status'] = 'sent') =>
  ({
    id: 'v1',
    consultantId: 'c1',
    status,
    content: {} as CvContent,
    layout: {} as CvLayout,
    createdBy: 'author',
  }) as CvVersion

/** Active share with these differences. */
const link = (changes: Partial<ShareLink> = {}) =>
  ({
    id: 's1',
    expiresAt: inDays(1),
    revokedAt: null,
    allowDownload: false,
    ...changes,
  }) as ShareLink

/** Access through a personal link, valid by default. */
const access = (
  changes: Partial<ShareLink> = {},
  recipient: Partial<ShareRecipient> = {},
  status: CvVersion['status'] = 'sent',
): RecipientAccess => ({
  recipient: {
    id: 'r1',
    name: 'Alex Client',
    email: 'alex@client.example',
    revokedAt: null,
    passwordHash: 'hash:secret',
    ...recipient,
  } as RecipientAccess['recipient'],
  link: link(changes),
  version: version(status),
})

/** Request creating a share for one recipient. */
const SHARE = {
  recipients: [{ name: 'Alex', email: 'alex@client.example' }],
  expiresInDays: 30,
  allowDownload: false,
}

/** Service over fakes, on one version, one share and one pending request; `onWrite` is what a write reads once it holds the lock. */
const setup = (
  options: {
    version?: CvVersion
    consultantActive?: boolean
    locked?: boolean
    stored?: RecipientAccess
    onWrite?: { version?: CvVersion; active?: boolean; link?: ShareLink; recipients?: number }
    /** Whether the request is still pending when it is decided. */
    pending?: boolean
  } = {},
) => {
  const calls = {
    shares: [] as { link: Partial<ShareLink>; recipients: Record<string, string>[] }[],
    expiries: [] as Date[],
    filters: [] as ShareFilter[],
    decisions: [] as unknown[],
    views: [] as unknown[],
    pages: [] as Record<string, unknown>[],
    pdfs: [] as Record<string, unknown>[],
    passwordPages: [] as unknown[],
  }
  const read = options.version ?? version()
  const active = options.consultantActive ?? true
  const { onWrite = {} } = options
  const runVersionGuard = (guard: VersionGuard) =>
    guard(onWrite.version ?? read, { active: onWrite.active ?? active })
  const runGuards = (guards: ShareWriteGuards) => {
    runVersionGuard(guards.version)
    guards.share(onWrite.link ?? link(), onWrite.recipients ?? 1)
  }
  /** Stored recipients, in the order given. */
  const stored = (values: Partial<ShareLink>, recipients: { name: string }[]) => {
    calls.shares.push({ link: values, recipients: recipients as Record<string, string>[] })
    return {
      link: { ...link(), ...values },
      recipients: recipients.map((r, i) => ({ id: `r${i}`, name: r.name })),
    }
  }
  const shares = {
    create: async (
      values: Partial<ShareLink>,
      recipients: { name: string }[],
      guard: VersionGuard,
    ) => {
      runVersionGuard(guard)
      return stored(values, recipients)
    },
    list: async (filter: ShareFilter) => {
      calls.filters.push(filter)
      return { items: [], total: 0 }
    },
    setExpiry: async (_id: string, expiresAt: Date, guards: ShareWriteGuards) => {
      runGuards(guards)
      calls.expiries.push(expiresAt)
      return { ...link({ expiresAt }), recipients: [] }
    },
    addRecipients: async (
      _id: string,
      recipients: { name: string }[],
      guards: ShareWriteGuards,
    ) => {
      runGuards(guards)
      return stored({}, recipients)
    },
    revoke: async () => true,
    revokeRecipient: async () => true,
    findRecipientByTokenHash: async (hash: string) =>
      hash === 'sha:valid' ? (options.stored ?? access()) : null,
    reservePasswordAttempt: async () => !options.locked,
    recordPasswordSuccess: async () => undefined,
    recordView: async (recipientId: string, downloaded: boolean) => {
      calls.views.push({ recipientId, downloaded })
    },
    findPendingRequest: async (id: string) =>
      id === 'q1'
        ? ({ id, name: 'Emma', email: 'emma@client.example' } as PendingAccessRequest)
        : null,
    acceptRequest: async (
      _request: unknown,
      recipient: { name: string },
      decision: unknown,
      guards: ShareWriteGuards,
    ) => {
      runGuards(guards)
      calls.decisions.push(decision)
      return options.pending === false ? null : stored({}, [recipient])
    },
    refuseRequest: async () => options.pending !== false,
  } as unknown as ShareRepository
  const versions = {
    findById: async () => read,
    consultantState: async () => ({ active }),
    findContact: async (userId: string) =>
      userId === 'gone'
        ? null
        : { name: `Nom ${userId}`, email: `${userId}@example.com`, phone: null },
  } as unknown as VersionRepository
  let tokens = 0
  const service = createShareService(shares, versions, {
    rendering: {
      page: async (_document, page) => {
        calls.pages.push(page)
        return '<html>'
      },
      pdf: async (_document, pdf) => {
        calls.pdfs.push(pdf)
        return new Uint8Array([1])
      },
      passwordPage: async (page) => {
        calls.passwordPages.push(page)
        return '<form>'
      },
      requestPage: async () => '<form>',
      messagePage: async () => '<p>',
    },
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

describe('création d’un partage', () => {
  test('chaque destinataire reçoit son jeton et son mot de passe ; seules leurs empreintes sont stockées', async () => {
    const { service, calls } = setup()
    const issued = await service.create(commercial, 'v1', {
      ...SHARE,
      recipients: [...SHARE.recipients, { name: 'Sam', email: 'sam@client.example' }],
    })
    assert.equal(issued.expiresAt.getTime(), inDays(30).getTime())
    assert.deepEqual(
      issued.recipients.map((r) => [r.recipient.name, r.token, r.password]),
      [
        ['Alex', 'token1', 'password1'],
        ['Sam', 'token2', 'password2'],
      ],
    )
    assert.deepEqual(
      calls.shares[0]?.recipients.map((r) => [r.tokenHash, r.passwordHash]),
      [
        ['sha:token1', 'hash:password1'],
        ['sha:token2', 'hash:password2'],
      ],
    )
  })

  test('une version archivée ne se partage plus, avant ou pendant l’écriture', async () => {
    for (const options of [
      { version: version('archived') },
      { version: version('ready'), onWrite: { version: version('archived') } },
    ]) {
      const { service, calls } = setup(options)
      await assert.rejects(service.create(commercial, 'v1', SHARE), VersionLockedError)
      assert.deepEqual(calls.shares, [])
    }
  })

  test('un consultant désactivé est refusé avant la règle de la version, avant ou pendant l’écriture', async () => {
    for (const options of [
      { consultantActive: false, version: version('archived') },
      { onWrite: { active: false, version: version('archived') } },
    ]) {
      const { service } = setup(options)
      await assert.rejects(service.create(commercial, 'v1', SHARE), ConsultantInactiveError)
    }
  })
})

describe('liste des partages', () => {
  const page = { limit: 50, offset: 0 }

  test('un consultant ne lit que les partages de son CV', async () => {
    const { service, calls } = setup()
    const consultant = userWith(['consultant'], 'c1')
    await service.list(consultant, page)
    await assert.rejects(service.list(consultant, { ...page, consultantId: 'c2' }), ForbiddenError)
    await assert.rejects(service.list(userWith(['consultant']), page), ForbiddenError)
    await service.list(userWith(['manager']), page)
    assert.deepEqual(calls.filters, [{ ...page, consultantId: 'c1' }, page])
  })
})

describe('changements d’un partage', () => {
  test('la fin se déplace jusqu’à 90 jours, jamais dans le passé', async () => {
    const { service, calls } = setup()
    for (const date of [NOW, inDays(-1), new Date(inDays(90).getTime() + 1)]) {
      await assert.rejects(service.setExpiry(commercial, 's1', date), InvalidShareExpiryError)
    }
    await service.setExpiry(commercial, 's1', inDays(90))
    assert.deepEqual(calls.expiries, [inDays(90)])
  })

  test('un partage terminé ne change plus et ne reçoit plus personne', async () => {
    for (const ended of [link({ expiresAt: NOW }), link({ revokedAt: NOW })]) {
      const { service } = setup({ onWrite: { link: ended } })
      await assert.rejects(service.setExpiry(commercial, 's1', inDays(5)), ShareEndedError)
      await assert.rejects(
        service.addRecipients(commercial, 's1', SHARE.recipients),
        ShareEndedError,
      )
    }
  })

  test('les destinataires actifs restent sous la limite', async () => {
    const full = setup({ onWrite: { recipients: MAX_SHARE_RECIPIENTS } })
    await assert.rejects(
      full.service.addRecipients(commercial, 's1', SHARE.recipients),
      ShareFullError,
    )
    // A full share is still extended.
    await full.service.setExpiry(commercial, 's1', inDays(5))
    const last = setup({ onWrite: { recipients: MAX_SHARE_RECIPIENTS - 1 } })
    await last.service.addRecipients(commercial, 's1', SHARE.recipients)
  })

  test('réservés aux commerciaux et administrateurs', async () => {
    const { service } = setup()
    for (const user of [userWith(['manager']), userWith(['consultant'], 'c1')]) {
      for (const attempt of [
        service.create(user, 'v1', SHARE),
        service.setExpiry(user, 's1', inDays(5)),
        service.addRecipients(user, 's1', SHARE.recipients),
        service.revoke(user, 's1'),
        service.revokeRecipient(user, 'r1'),
        service.listRequests(user),
        service.acceptRequest(user, 'q1', null),
        service.refuseRequest(user, 'q1'),
      ]) {
        await assert.rejects(attempt, ForbiddenError)
      }
    }
  })

  test('les liens se retirent encore quand la version est archivée ou le consultant désactivé', async () => {
    const { service } = setup({ version: version('archived'), consultantActive: false })
    await service.revoke(commercial, 's1')
    await service.revokeRecipient(commercial, 'r1')
  })
})

describe('demandes d’accès', () => {
  test('acceptée, elle suit la date du partage ou sa propre durée', async () => {
    const { service, calls } = setup()
    const issued = await service.acceptRequest(commercial, 'q1', null)
    assert.deepEqual(
      issued.recipients.map((r) => r.recipient.name),
      ['Emma'],
    )
    await service.acceptRequest(commercial, 'q1', 7)
    assert.deepEqual(calls.decisions, [
      { decidedBy: commercial.id, ownEnd: null },
      { decidedBy: commercial.id, ownEnd: inDays(7) },
    ])
  })

  test('inconnue ou déjà traitée, elle n’ouvre rien', async () => {
    await assert.rejects(
      setup().service.acceptRequest(commercial, 'inconnue', null),
      AccessRequestNotFoundError,
    )
    const { service, calls } = setup({ pending: false })
    await assert.rejects(service.acceptRequest(commercial, 'q1', 7), AccessRequestNotFoundError)
    await assert.rejects(service.refuseRequest(commercial, 'q1'), AccessRequestNotFoundError)
    assert.deepEqual(calls.shares, [])
  })
})

describe('espace du client', () => {
  test('un lien retiré, échu ou d’une version archivée ne s’ouvre plus ; seul l’échu mène encore à une demande', async () => {
    const { service } = setup()
    assert.equal((await service.open('valid'))?.expired, false)
    assert.equal(await service.open('inconnu'), null)
    for (const [stored, requestable] of [
      [access({ expiresAt: NOW }), true],
      [access({ revokedAt: NOW }), false],
      [access({}, { revokedAt: NOW }), false],
      [access({}, {}, 'archived'), false],
    ] as const) {
      const link = await setup({ stored }).service.open('valid')
      assert.equal(link?.expired ?? null, requestable ? true : null)
    }
  })

  test('mot de passe : verrouillé, faux, puis juste avec la preuve d’appareil', async () => {
    const locked = setup({ locked: true }).service
    assert.deepEqual(await locked.checkPassword(access(), 'secret', '192.0.2.1'), {
      result: 'locked',
    })
    const { service } = setup()
    assert.deepEqual(await service.checkPassword(access(), 'faux', '192.0.2.1'), {
      result: 'wrong',
    })
    assert.equal((await service.checkPassword(access(), 'secret', '192.0.2.1')).result, 'ok')
    assert.equal(service.isUnlocked(access(), 'device:r1'), true)
    assert.equal(service.isUnlocked(access(), 'device:autre'), false)
    assert.equal(service.isUnlocked(access(), undefined), false)
  })

  test('avant le mot de passe, la page ne donne que les initiales et la date de fin', async () => {
    const { service, calls } = setup()
    await service.passwordPage(access(), { wrongPassword: false, requestUrl: 'x' })
    assert.deepEqual(calls.passwordPages, [
      { wrongPassword: false, requestUrl: 'x', initials: 'A. C.', expiresOn: '2 juin 2026' },
    ])
  })

  test('la page trace la consultation et nomme le destinataire ; elle n’annonce le filigrane qu’avec le PDF', async () => {
    const { service, calls } = setup()
    const urls = { downloadUrl: 'x/pdf', requestUrl: 'x/demande', userAgent: null }
    await service.renderPage(access(), urls)
    await service.renderPage(access({ allowDownload: true }), urls)
    const [closed, open] = calls.pages
    assert.match(String(closed?.notice), /Destinataire : Alex Client, jusqu’au 2 juin 2026\.$/)
    assert.equal(closed?.downloadUrl, undefined)
    assert.match(String(open?.notice), /Le PDF porte son nom, son e-mail et la date\.$/)
    assert.equal(open?.downloadUrl, 'x/pdf')

    await assert.rejects(service.renderPdf(access(), null), ForbiddenError)
    await service.renderPdf(access({ allowDownload: true }), null)
    assert.equal(calls.pdfs[0]?.watermark, 'Alex Client • alex@client.example • 1 juin 2026')
    assert.deepEqual(calls.views, [
      { recipientId: 'r1', downloaded: false },
      { recipientId: 'r1', downloaded: false },
      { recipientId: 'r1', downloaded: true },
    ])
  })

  test('le CV montre le commercial qui l’a partagé, sinon l’auteur de la version, sinon personne', async () => {
    const { service, calls } = setup()
    const urls = { downloadUrl: 'x/pdf', requestUrl: 'x/demande', userAgent: null }
    for (const createdBy of ['sharer', null, 'gone']) {
      await service.renderPage(access({ createdBy }), urls)
    }
    assert.deepEqual(
      calls.pages.map((page) => (page.contact as { email: string } | undefined)?.email),
      ['sharer@example.com', 'author@example.com', undefined],
    )
  })
})
