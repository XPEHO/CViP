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
import {
  ConsultantInactiveError,
  CvConflictError,
  UnknownSectorError,
  VersionLockedError,
} from './cv.errors.ts'
import { createCvService } from './cv.service.ts'
import type { CvRendering } from './cv.service.ts'

const NOW = new Date('2026-06-01T10:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000
const LAYOUT: CvLayout = {
  order: ['summary'],
  hidden: [],
  featuredCategories: [],
  anonymized: false,
}

/** Master CV content with the given skills and sectors. */
const content = (skills: string[] = [], sectors: string[] = []) =>
  ({
    firstName: 'Camille',
    lastName: 'Exemple',
    skills: skills.map((name) => ({ name })),
    languages: [],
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
  createdBy: 'author',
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
 * `stored` is the access found for the token `valid`; `version` is the version every lookup finds and
 * `master` the master CV content.
 */
const setup = (
  options: {
    sectors?: string[]
    locked?: boolean
    stored?: RecipientAccess
    version?: CvVersion
    /** Version found once the write holds the lock on its row, when another request changed it meanwhile. */
    writing?: CvVersion
    master?: CvContent
    /** Whether the consultant of the versions is still active once the write holds the lock; `true` by default. */
    consultantActive?: boolean
    /** Whether the consultant is still active once the write holds the lock, when it was deactivated meanwhile. */
    consultantActiveOnWrite?: boolean
  } = {},
) => {
  const calls = {
    saved: [] as unknown[],
    created: [] as unknown[],
    shares: [] as unknown[],
    views: [] as unknown[],
    updated: [] as unknown[],
    pages: [] as unknown[],
    documents: [] as unknown[],
    resolved: [] as string[],
    pdfs: [] as unknown[],
    listed: [] as unknown[],
    confirmed: [] as string[],
  }
  const consultant = { active: options.consultantActive ?? true }
  const consultantOnWrite = { active: options.consultantActiveOnWrite ?? consultant.active }
  const cvs = {
    listConsultants: async (filter: unknown) => {
      calls.listed.push(filter)
      return []
    },
    load: async () => ({
      content: options.master ?? content(),
      updatedAt: NOW,
      consultantActive: consultant.active,
    }),
    save: async (_id: string, _content: CvContent, references: unknown) => {
      calls.saved.push(references)
      return true
    },
    findSectors: async () =>
      new Map(
        (options.sectors ?? []).map((name) => [name.toLowerCase(), { id: `id-${name}`, name }]),
      ),
    confirm: async (id: string, updatedAt: Date) => {
      calls.confirmed.push(id)
      return updatedAt.getTime() === NOW.getTime() ? NOW : 'changed'
    },
  } as unknown as CvRepository
  const versions = {
    findById: async () => options.version ?? version,
    consultantState: async () => consultant,
    update: async (
      _id: string,
      values: Partial<CvVersion>,
      guard?: (stored: CvVersion, consultant: { active: boolean }) => void,
    ) => {
      guard?.(options.writing ?? options.version ?? version, consultantOnWrite)
      calls.updated.push(values)
      return { ...(options.version ?? version), ...values }
    },
    create: async (values: unknown, guard?: (consultant: { active: boolean }) => void) => {
      guard?.(consultantOnWrite)
      calls.created.push(values)
      return version
    },
    createShare: async (
      link: unknown,
      recipients: { name: string }[],
      guard?: (stored: CvVersion, consultant: { active: boolean }) => void,
    ) => {
      guard?.(options.writing ?? options.version ?? version, consultantOnWrite)
      calls.shares.push({ link, recipients })
      return { link, recipients: recipients.map((r, i) => ({ id: `r${i}`, name: r.name })) }
    },
    revokeShare: async () => true,
    revokeRecipient: async () => true,
    findRecipientByTokenHash: async (hash: string) =>
      hash === 'sha:valid' ? (options.stored ?? access()) : null,
    reservePasswordAttempt: async () => !options.locked,
    recordPasswordSuccess: async () => undefined,
    recordView: async (recipientId: string, downloaded: boolean) => {
      calls.views.push({ recipientId, downloaded })
    },
    findContact: async (userId: string) =>
      userId === 'gone'
        ? null
        : { name: `Nom ${userId}`, email: `${userId}@example.com`, phone: null },
  } as unknown as VersionRepository
  const rendering: CvRendering = {
    defaultLayout: LAYOUT,
    page: async (document, options) => {
      calls.documents.push(document)
      calls.pages.push(options)
      return '<html>'
    },
    pdf: async (_document, options) => {
      calls.pdfs.push(options)
      return new Uint8Array([1])
    },
    passwordPage: async () => '<form>',
  }
  let tokens = 0
  const service = createCvService(cvs, versions, {
    resolveSkill: async (name) => {
      calls.resolved.push(name)
      return `skill-${name}`
    },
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
    await assert.rejects(
      service.listConsultants(userWith(['consultant'], 'c1'), {}),
      ForbiddenError,
    )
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

describe('aperçu du CV maître en cours de saisie', () => {
  const master = { ...content(), firstName: 'Camille', lastName: 'Exemple' }
  const draft = {
    ...content(['Compétence inédite'], ['banque']),
    firstName: 'Autre',
    lastName: 'Personne',
    jobTitle: 'Architecte',
  }

  test('rend le contenu reçu, sous le nom de la fiche du consultant', async () => {
    const { service, calls } = setup({ sectors: ['Banque'], master })
    await service.renderMasterCvDraft(userWith(['consultant'], 'c1'), 'c1', draft)
    assert.deepEqual(calls.documents, [
      {
        content: {
          ...draft,
          sectors: ['Banque'],
          firstName: 'Camille',
          lastName: 'Exemple',
          skills: [{ name: 'Compétence inédite' }],
        },
        layout: LAYOUT,
      },
    ])
  })

  test('n’enregistre rien et ne crée aucune compétence dans le référentiel', async () => {
    const { service, calls } = setup({ sectors: ['Banque'] })
    await service.renderMasterCvDraft(userWith(['admin']), 'c1', draft)
    assert.deepEqual(calls.saved, [])
    assert.deepEqual(calls.resolved, [])
  })

  test('ignore le masquage et la mise en avant, comme l’enregistrement', async () => {
    const { service, calls } = setup()
    const experience = { company: 'Client fictif', skills: [] }
    await service.renderMasterCvDraft(userWith(['admin']), 'c1', {
      ...content(),
      skills: [
        { name: 'Vue.js', hidden: true },
        { name: 'Docker', featured: true },
      ],
      experiences: [{ ...experience, hidden: true }],
    } as unknown as CvContent)
    const [document] = calls.documents as { content: CvContent }[]
    assert.deepEqual(document?.content.skills, [{ name: 'Vue.js' }, { name: 'Docker' }])
    assert.deepEqual(document?.content.experiences, [experience])
  })

  test('montre les langues et les secteurs tels que l’enregistrement les garde', async () => {
    const { service, calls } = setup({ sectors: ['Banque', 'Assurance'] })
    await service.renderMasterCvDraft(userWith(['admin']), 'c1', {
      ...content([], ['banque', 'Assurance', 'BANQUE']),
      languages: [
        { code: 'en', level: 'B2' },
        { code: 'de', level: 'A2' },
        { code: 'en', level: 'C1' },
      ],
    } as unknown as CvContent)
    const [document] = calls.documents as { content: CvContent }[]
    assert.deepEqual(document?.content.sectors, ['Banque', 'Assurance'])
    assert.deepEqual(document?.content.languages, [
      { code: 'en', level: 'C1' },
      { code: 'de', level: 'A2' },
    ])
  })

  test('un secteur inconnu est refusé, comme à l’enregistrement', async () => {
    const { service, calls } = setup({ sectors: ['Banque'] })
    await assert.rejects(
      service.renderMasterCvDraft(userWith(['admin']), 'c1', content([], ['Spatial'])),
      UnknownSectorError,
    )
    assert.deepEqual(calls.documents, [])
  })

  test('réservé à qui peut enregistrer le CV : ni un commercial, ni un autre consultant', async () => {
    const { service, calls } = setup({ sectors: ['Banque'] })
    for (const user of [userWith(['commercial']), userWith(['consultant'], 'c2')])
      await assert.rejects(service.renderMasterCvDraft(user, 'c1', draft), ForbiddenError)
    assert.deepEqual(calls.documents, [])
  })
})

describe('confirmation du CV maître', () => {
  test('rend la date de confirmation', async () => {
    const { service, calls } = setup()
    assert.equal(await service.confirmMasterCv(userWith(['consultant'], 'c1'), 'c1', NOW), NOW)
    assert.deepEqual(calls.confirmed, ['c1'])
  })

  test('refusée quand le CV a changé depuis qu’il a été lu', async () => {
    const { service } = setup()
    await assert.rejects(
      service.confirmMasterCv(userWith(['consultant'], 'c1'), 'c1', new Date(0)),
      CvConflictError,
    )
  })

  test('réservée à qui peut enregistrer le CV : ni un commercial, ni un autre consultant', async () => {
    const { service, calls } = setup()
    for (const user of [userWith(['commercial']), userWith(['consultant'], 'c2')])
      await assert.rejects(service.confirmMasterCv(user, 'c1', NOW), ForbiddenError)
    assert.deepEqual(calls.confirmed, [])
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

describe('mise à jour d’une version', () => {
  test('la catégorie d’une compétence reste celle de la version, jamais celle envoyée', async () => {
    const stored = {
      ...version,
      content: {
        ...content(),
        skills: [
          { name: 'Vue.js', category: 'Front-end', level: null, years: null },
          { name: 'Kafka', category: null, level: null, years: null },
        ],
      },
    } as CvVersion
    const { service, calls } = setup({ version: stored })
    const sent = {
      ...stored.content,
      skills: [
        { name: 'vue.js', category: 'Inventée', level: 5, years: null },
        { name: 'Kafka', category: 'Data', level: null, years: null },
        { name: 'Nouvelle', category: 'Autre', level: null, years: null },
      ],
    }
    await service.updateVersion(userWith(['commercial']), 'v1', { content: sent })
    const [values] = calls.updated as { content: CvContent }[]
    assert.deepEqual(
      values!.content.skills.map((skill) => [skill.name, skill.category, skill.level]),
      [
        ['vue.js', 'Front-end', 5],
        ['Kafka', null, null],
        ['Nouvelle', null, null],
      ],
    )
  })
})

describe('compétences clés d’une version', () => {
  const skill = { category: null, level: null, years: null }

  test('la marque « clé » reste celle de la version, jamais celle envoyée', async () => {
    const stored = {
      ...version,
      content: {
        ...content(),
        skills: [
          { ...skill, name: 'Vue.js', key: true },
          { ...skill, name: 'Kafka' },
        ],
      },
    } as CvVersion
    const { service, calls } = setup({ version: stored })
    const sent = {
      ...stored.content,
      skills: [
        { ...skill, name: 'vue.js' },
        { ...skill, name: 'Kafka', key: true },
        { ...skill, name: 'Nouvelle', key: true },
      ],
    }
    await service.updateVersion(userWith(['commercial']), 'v1', { content: sent })
    const [values] = calls.updated as { content: CvContent }[]
    assert.deepEqual(
      values!.content.skills.map((entry) => [entry.name, entry.key]),
      [
        ['vue.js', true],
        ['Kafka', undefined],
        ['Nouvelle', undefined],
      ],
    )
  })

  test('la marque n’est reprise qu’une fois par compétence enregistrée', async () => {
    const stored = {
      ...version,
      content: { ...content(), skills: [{ ...skill, name: 'Kafka', key: true }] },
    } as CvVersion
    const { service, calls } = setup({ version: stored })
    const sent = {
      ...stored.content,
      skills: Array.from({ length: 6 }, () => ({ ...skill, name: 'Kafka' })),
    }
    await service.updateVersion(userWith(['commercial']), 'v1', { content: sent })
    const [values] = calls.updated as { content: CvContent }[]
    assert.deepEqual(
      values!.content.skills.map((entry) => entry.key),
      [true, undefined, undefined, undefined, undefined, undefined],
    )
  })
})

describe('version envoyée ou archivée', () => {
  const commercial = userWith(['commercial'])
  /** Version stored with this status. */
  const stored = (status: CvVersion['status']) => ({ ...version, status }) as CvVersion
  const share = {
    recipients: [{ name: 'Alex', email: 'alex@client.example' }],
    expiresInDays: 30,
    allowDownload: false,
  }

  test('le contenu et la mise en page ne se modifient plus, même identiques ou avec un nom valide', async () => {
    for (const status of ['sent', 'archived'] as const) {
      const { service, calls } = setup({ version: stored(status) })
      for (const values of [
        { content: version.content },
        { layout: LAYOUT },
        { name: 'Nouveau nom', content: version.content },
        { name: 'Nouveau nom', status, layout: LAYOUT },
      ]) {
        await assert.rejects(
          service.updateVersion(commercial, 'v1', values),
          VersionLockedError,
          `${status} ${Object.keys(values).join('+')}`,
        )
      }
      assert.deepEqual(calls.updated, [], status)
    }
  })

  test('une version envoyée se renomme et s’archive, son statut inchangé est accepté', async () => {
    const { service, calls } = setup({ version: stored('sent') })
    await service.updateVersion(commercial, 'v1', { name: 'Autre nom' })
    await service.updateVersion(commercial, 'v1', { name: 'Autre nom', status: 'sent' })
    await service.updateVersion(commercial, 'v1', { status: 'archived' })
    assert.deepEqual(calls.updated, [
      { name: 'Autre nom' },
      { name: 'Autre nom', status: 'sent' },
      { status: 'archived' },
    ])
  })

  test('une version envoyée ou archivée ne revient ni en brouillon ni en prête', async () => {
    for (const status of ['sent', 'archived'] as const) {
      const { service, calls } = setup({ version: stored(status) })
      for (const target of ['draft', 'ready'] as const) {
        await assert.rejects(
          service.updateVersion(commercial, 'v1', { status: target }),
          VersionLockedError,
          `${status} → ${target}`,
        )
      }
      assert.deepEqual(calls.updated, [], status)
    }
  })

  test('une version archivée peut seulement être renommée : elle ne repasse pas en envoyée', async () => {
    const { service, calls } = setup({ version: stored('archived') })
    await service.updateVersion(commercial, 'v1', { name: 'Autre nom', status: 'archived' })
    await assert.rejects(
      service.updateVersion(commercial, 'v1', { status: 'sent' }),
      VersionLockedError,
    )
    assert.deepEqual(calls.updated, [{ name: 'Autre nom', status: 'archived' }])
  })

  test('un brouillon ou une version prête se modifie et passe en envoyée ou archivée comme avant', async () => {
    for (const status of ['draft', 'ready'] as const) {
      const { service, calls } = setup({ version: stored(status) })
      await service.updateVersion(commercial, 'v1', { content: version.content, status: 'sent' })
      await service.updateVersion(commercial, 'v1', { status: 'archived' })
      assert.equal(calls.updated.length, 2, status)
    }
  })

  test('le refus passe après les droits et la recherche de la version', async () => {
    await assert.rejects(
      setup({ version: stored('sent') }).service.updateVersion(userWith(['manager']), 'v1', {
        content: version.content,
      }),
      ForbiddenError,
    )
  })

  test('une version changée par une autre requête pendant l’écriture est refusée sous le verrou', async () => {
    const { service, calls } = setup({ version: stored('draft'), writing: stored('sent') })
    await assert.rejects(
      service.updateVersion(commercial, 'v1', { content: version.content }),
      VersionLockedError,
    )
    await assert.rejects(service.resyncVersion(commercial, 'v1', {}), VersionLockedError)
    assert.deepEqual(calls.updated, [])
  })

  test('une version archivée ne se partage plus, une version envoyée se partage à d’autres destinataires', async () => {
    const archived = setup({ version: stored('archived') })
    await assert.rejects(archived.service.createShare(commercial, 'v1', share), VersionLockedError)
    assert.deepEqual(archived.calls.shares, [])

    const sent = setup({ version: stored('sent') })
    const issued = await sent.service.createShare(commercial, 'v1', share)
    assert.equal(issued.recipients.length, 1)
    assert.equal(sent.calls.shares.length, 1)
  })

  test('un partage créé pendant l’archivage est refusé sous le verrou', async () => {
    const { service, calls } = setup({ version: stored('ready'), writing: stored('archived') })
    await assert.rejects(service.createShare(commercial, 'v1', share), VersionLockedError)
    assert.deepEqual(calls.shares, [])
  })

  test('un lien d’une version archivée ne s’ouvre plus, même resté actif en base', async () => {
    const open = access()
    assert.ok(await setup({ stored: open }).service.openShare('valid'))
    const archived = { ...open, version: stored('archived') }
    assert.equal(await setup({ stored: archived }).service.openShare('valid'), null)
    const sent = { ...open, version: stored('sent') }
    assert.ok(await setup({ stored: sent }).service.openShare('valid'))
  })

  test('la révocation d’un partage ou d’un destinataire reste permise sur une version envoyée ou archivée', async () => {
    for (const status of ['sent', 'archived'] as const) {
      const { service } = setup({ version: stored(status) })
      await service.revokeShare(commercial, 's1')
      await service.revokeRecipient(commercial, 'r1')
    }
  })
})

describe('aperçu d’une version non enregistrée', () => {
  const commercial = userWith(['commercial'])
  const draftContent = {
    ...content(['Vue.js']),
    skills: [{ name: 'Vue.js', category: 'Forgée' }],
  } as unknown as CvContent
  const draftLayout: CvLayout = { ...LAYOUT, anonymized: true }
  const stored = {
    ...version,
    content: {
      ...content(),
      skills: [{ name: 'vue.js', category: 'Frameworks' }],
    } as unknown as CvContent,
  } as CvVersion

  test('rend le brouillon sans rien écrire, la catégorie venant de la version enregistrée', async () => {
    const { service, calls } = setup({ version: stored })
    const html = await service.renderVersionDraft(commercial, 'v1', {
      content: draftContent,
      layout: draftLayout,
    })
    assert.equal(html, '<html>')
    assert.deepEqual(calls.documents, [
      {
        content: { ...draftContent, skills: [{ name: 'Vue.js', category: 'Frameworks' }] },
        layout: draftLayout,
      },
    ])
    assert.deepEqual([calls.updated, calls.created, calls.resolved], [[], [], []])
  })

  test('sans contenu ni mise en page, rend la version enregistrée', async () => {
    const { service, calls } = setup({ version: stored })
    await service.renderVersionDraft(commercial, 'v1', {})
    assert.deepEqual(calls.documents, [{ content: stored.content, layout: LAYOUT }])
  })

  test('mêmes droits de lecture que l’aperçu enregistré', async () => {
    const { service } = setup()
    await service.renderVersionDraft(userWith(['consultant'], 'c1'), 'v1', {})
    await assert.rejects(
      service.renderVersionDraft(userWith(['consultant'], 'c2'), 'v1', {}),
      ForbiddenError,
    )
  })

  test('une version envoyée ou d’un consultant désactivé rend ses valeurs enregistrées', async () => {
    for (const options of [
      { version: { ...stored, status: 'sent' } as CvVersion },
      { version: stored, consultantActive: false },
    ]) {
      const { service, calls } = setup(options)
      await service.renderVersionDraft(commercial, 'v1', {
        content: draftContent,
        layout: draftLayout,
      })
      assert.deepEqual(calls.documents, [{ content: stored.content, layout: LAYOUT }])
    }
  })
})

describe('consultant désactivé', () => {
  const commercial = userWith(['commercial'])
  const share = {
    recipients: [{ name: 'Alex', email: 'alex@client.example' }],
    expiresInDays: 30,
    allowDownload: false,
  }

  test('ses versions ne se créent, ne se modifient, ne se dupliquent ni ne se partagent plus', async () => {
    const { service, calls } = setup({ consultantActive: false })
    const refused = [
      service.createVersion(commercial, 'c1', 'AO'),
      service.updateVersion(commercial, 'v1', { name: 'Autre nom' }),
      service.updateVersion(commercial, 'v1', { status: 'archived' }),
      service.duplicateVersion(commercial, 'v1'),
      service.resyncVersion(commercial, 'v1', {}),
      service.createShare(commercial, 'v1', share),
    ]
    for (const attempt of refused) await assert.rejects(attempt, ConsultantInactiveError)
    assert.deepEqual([calls.created, calls.updated, calls.shares], [[], [], []])
  })

  test('ses versions se lisent encore, et leurs liens se révoquent', async () => {
    const { service } = setup({ consultantActive: false })
    await service.getVersion(commercial, 'v1')
    await service.renderVersion(commercial, 'v1')
    await service.revokeShare(commercial, 's1')
    await service.revokeRecipient(commercial, 'r1')
  })

  test('le consultant désactivé est refusé avant la règle de la version', async () => {
    const { service } = setup({ consultantActive: false, version: { ...version, status: 'sent' } })
    await assert.rejects(
      service.updateVersion(commercial, 'v1', { content: version.content }),
      ConsultantInactiveError,
    )
    await assert.rejects(service.resyncVersion(commercial, 'v1', {}), ConsultantInactiveError)
  })

  test('un consultant désactivé pendant l’écriture est refusé sous le verrou, avant la règle de la version', async () => {
    const { service } = setup({
      consultantActiveOnWrite: false,
      version: { ...version, status: 'sent' },
    })
    await assert.rejects(
      service.updateVersion(commercial, 'v1', { name: 'Autre nom' }),
      ConsultantInactiveError,
    )
  })

  test('les consultants désactivés ne sont listés que pour les RH et les administrateurs', async () => {
    const { service, calls } = setup()
    await service.listConsultants(commercial, { q: 'java' })
    await service.listConsultants(userWith(['hr']), { includeInactive: true })
    await service.listConsultants(userWith(['admin']), { includeInactive: true })
    for (const roles of [['commercial'], ['manager']] as const) {
      await assert.rejects(
        service.listConsultants(userWith([...roles]), { includeInactive: true }),
        ForbiddenError,
      )
    }
    assert.deepEqual(calls.listed, [
      { q: 'java' },
      { includeInactive: true },
      { includeInactive: true },
    ])
  })
})

describe('resynchronisation d’une version', () => {
  test('la version reprend le CV maître, garde ses choix et prend la date du CV maître', async () => {
    const stored = {
      ...version,
      content: {
        ...content(['Vue.js']),
        summary: 'Réécrite',
        skills: [{ name: 'Vue.js', category: null, level: null, years: null, featured: true }],
      },
      layout: { ...LAYOUT, featuredCategories: ['Data'] },
      sourceUpdatedAt: new Date('2026-01-01T00:00:00Z'),
    } as CvVersion
    const master = {
      ...content(),
      summary: 'Maître',
      skills: [{ name: 'Vue.js', category: 'Full-Stack', level: 4, years: 2 }],
    } as CvContent
    const { service, calls } = setup({ version: stored, master })

    const result = await service.resyncVersion(userWith(['commercial']), 'v1', {})

    const [values] = calls.updated as {
      content: CvContent
      layout: CvLayout
      sourceUpdatedAt: Date
    }[]
    assert.deepEqual(values!.content.skills, [
      { name: 'Vue.js', category: 'Full-Stack', level: 4, years: 2, featured: true },
    ])
    assert.equal(values!.content.summary, 'Réécrite')
    assert.deepEqual(values!.layout.featuredCategories, [])
    assert.equal(values!.sourceUpdatedAt, NOW)
    assert.equal(result.outdated, false)
    assert.deepEqual(result.removedCategories, ['Data'])
  })

  test('seuls les commerciaux et l’administrateur resynchronisent une version', async () => {
    const { service, calls } = setup()
    await assert.rejects(
      service.resyncVersion(userWith(['consultant'], 'c1'), 'v1', {}),
      ForbiddenError,
    )
    await assert.rejects(service.resyncVersion(userWith(['hr']), 'v1', {}), ForbiddenError)
    assert.deepEqual(calls.updated, [])
  })

  test('une version envoyée ou archivée ne se resynchronise pas : on la duplique', async () => {
    for (const status of ['sent', 'archived'] as const) {
      const { service, calls } = setup({ version: { ...version, status } as CvVersion })
      await assert.rejects(
        service.resyncVersion(userWith(['commercial']), 'v1', {}),
        VersionLockedError,
        status,
      )
      assert.deepEqual(calls.updated, [])
    }
  })
})

describe('détail des écarts d’une version', () => {
  /** CV with every list the comparison reads. */
  const complete = () => ({ ...content(), education: [], certifications: [] })

  test('liste ce que le CV maître a de différent de la version, sans rien écrire', async () => {
    const stored = { ...version, content: { ...complete(), summary: 'Réécrite' } } as CvVersion
    const master = { ...complete(), summary: 'Maître' } as CvContent
    const { service, calls } = setup({ version: stored, master })

    const sections = await service.diffVersion(userWith(['commercial']), 'v1')

    assert.deepEqual(
      sections.map((section) => section.section),
      ['summary'],
    )
    assert.deepEqual(calls.updated, [])
  })

  test('un consultant ne lit que les écarts de ses propres versions', async () => {
    const { service } = setup()
    await assert.rejects(
      service.diffVersion(userWith(['consultant'], 'autre'), 'v1'),
      ForbiddenError,
    )
  })
})

describe('écart d’une version avec le CV maître', () => {
  test('une catégorie changée dans le référentiel depuis la copie met la version en écart', async () => {
    const copied = { name: 'Node', category: null, level: null, years: null }
    const stored = {
      ...version,
      content: { ...content(), skills: [copied] },
      sourceUpdatedAt: NOW,
    } as CvVersion
    const master = { ...content(), skills: [{ ...copied, category: 'Full-Stack' }] } as CvContent

    const fresh = await setup({ version: stored, master: stored.content }).service.getVersion(
      userWith(['commercial']),
      'v1',
    )
    const changed = await setup({ version: stored, master }).service.getVersion(
      userWith(['commercial']),
      'v1',
    )

    assert.equal(fresh.outdated, false)
    assert.equal(changed.outdated, true)
  })
})

describe('état du consultant d’une version', () => {
  test('la lecture d’une version dit si son consultant est encore actif', async () => {
    for (const consultantActive of [true, false]) {
      const stored = { ...version, content: content() } as CvVersion
      const read = await setup({ version: stored, consultantActive }).service.getVersion(
        userWith(['commercial']),
        'v1',
      )
      assert.equal(read.consultantActive, consultantActive)
    }
  })
})

describe('ingénieur d’affaires', () => {
  test('le CV partagé montre le commercial qui l’a partagé, sinon l’auteur de la version', async () => {
    const { service, calls } = setup()
    const user = userWith(['commercial'])
    await service.renderShared(access({ createdBy: 'sharer', allowDownload: true }), {
      downloadUrl: 'x/pdf',
      userAgent: null,
    })
    await service.sharedPdf(access({ createdBy: null, allowDownload: true }), null)
    await service.renderVersion(user, 'v1')
    await service.versionPdf(user, 'v1')
    const contacts = [...calls.pages, ...calls.pdfs].map(
      (options) => (options as { contact?: { email: string } }).contact?.email,
    )
    assert.deepEqual(contacts, [
      'sharer@example.com',
      'author@example.com',
      'author@example.com',
      'author@example.com',
    ])
  })

  test('sans compte connu, ni CV maître, aucun encart', async () => {
    const { service, calls } = setup()
    await service.renderShared(access({ createdBy: 'gone' }), { downloadUrl: 'x', userAgent: null })
    await service.renderMasterCv(userWith(['consultant'], 'c1'), 'c1')
    assert.deepEqual(
      calls.pages.map((options) => (options as { contact?: unknown }).contact),
      [undefined, undefined],
    )
  })
})
