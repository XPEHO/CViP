/** Shares of the versions with the clients: links, recipients, shared pages and access requests. */
import type { MessagePageOptions, PasswordPageOptions, RequestPageOptions } from 'cvip_cv_render'
import type { CvContact, CvDocument } from 'cvip_cv_render/document'
import type { ShareLink, ShareRecipient } from '../entities/Share.ts'
import type {
  AccessRequester,
  IssuedShare as StoredIssue,
  LockedLink,
  NewRecipient,
  PendingAccessRequest,
  RecipientAccess,
  ShareFilter,
  SharePage,
  ShareRepository,
  ShareWithRecipients,
  ShareWriteGuards,
} from '../repositories/share.repository.ts'
import type { VersionRepository } from '../repositories/version.repository.ts'
import { attemptPolicy } from './attempts.ts'
import { ForbiddenError } from './auth.errors.ts'
import { assertCan, assertCanRead } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import { createContactReader } from './contact.ts'
import {
  AccessRequestNotFoundError,
  InvalidShareExpiryError,
  ShareEndedError,
  ShareFullError,
  ShareNotFoundError,
  ShareRecipientNotFoundError,
  VersionNotFoundError,
} from './cv.errors.ts'
import { can } from './permissions.ts'
import { frenchDate, initialsOf } from './share-text.ts'
import { refuseArchived, refuseInactive, withActiveConsultant } from './version-guards.ts'

/** Most recipients of one share: each one costs a password hash, computed while the request waits. */
export const MAX_SHARE_RECIPIENTS = 20

/** Longest time a share stays open, in days from today. */
export const MAX_SHARE_DAYS = 90

/** Most access requests waiting on one share: anyone holding its link can send some. */
const MAX_PENDING_REQUESTS = 5

const DAY_MS = 24 * 60 * 60 * 1000

/** Confidentiality notice of the shared page. */
const CONFIDENTIALITY_NOTICE =
  'Document confidentiel transmis nominativement par XPEHO. Merci de ne pas le diffuser.'

/** Rendering of the shared CV and of the pages around it. */
export interface ShareRendering {
  page: (
    document: CvDocument,
    options: { contact?: CvContact; notice: string; downloadUrl?: string; requestUrl: string },
  ) => Promise<string>
  pdf: (
    document: CvDocument,
    options: { contact?: CvContact; watermark: string },
  ) => Promise<Uint8Array>
  passwordPage: (options: PasswordPageOptions) => Promise<string>
  requestPage: (options: RequestPageOptions) => Promise<string>
  messagePage: (options: MessagePageOptions) => Promise<string>
}

/** Device access to a shared CV, kept by the browser after the right password. */
export interface DeviceAccess {
  token: string
  expiresAt: Date
}

/** Primitives of the shared links, injected to keep the service testable. */
export interface ShareCrypto {
  generateToken: () => string
  generatePassword: () => string
  fingerprint: (token: string) => string
  hashPassword: (password: string) => Promise<string>
  verifyPassword: (password: string, hash: string) => Promise<boolean>
  /** Signed proof that this device entered the password of the recipient's link. */
  signDevice: (recipientId: string) => DeviceAccess
  /** Recipient proven by a device token, or `null` if it is invalid or expired. */
  readDevice: (token: string) => string | null
}

/** Personal link created for a recipient: the token and password are only known at this moment. */
export interface IssuedRecipient {
  recipient: ShareRecipient
  token: string
  password: string
}

/** Links just created on a share. */
export interface IssuedShare {
  expiresAt: Date
  allowDownload: boolean
  recipients: IssuedRecipient[]
}

/** Outcome of a password entered on a shared link; the right password gives the device its access. */
export type SharePasswordResult =
  { result: 'ok'; device: DeviceAccess } | { result: 'wrong' } | { result: 'locked' }

/** Person a link is created for. */
export type RecipientInput = Pick<ShareRecipient, 'name' | 'email'>

/** Personal link a client opened: an expired one no longer shows the CV, but still lets them ask for an access. */
export interface OpenedLink {
  access: RecipientAccess
  expired: boolean
}

/** Whether a share no longer opens at the given time. */
export const hasEnded = (share: Pick<ShareLink, 'expiresAt' | 'revokedAt'>, now: Date): boolean =>
  share.revokedAt !== null || share.expiresAt <= now

/** Service of the shares. */
export interface ShareService {
  create: (
    user: AuthUser,
    versionId: string,
    request: { recipients: RecipientInput[]; expiresInDays: number; allowDownload: boolean },
  ) => Promise<IssuedShare>
  listByVersion: (user: AuthUser, versionId: string) => Promise<ShareWithRecipients[]>
  /** Shares of every version; a consultant only gets those of their own CV. */
  list: (user: AuthUser, filter: ShareFilter) => Promise<SharePage>
  /** Moves the end of an active share, at most `MAX_SHARE_DAYS` days from now; links and passwords stay. */
  setExpiry: (user: AuthUser, shareId: string, expiresAt: Date) => Promise<ShareWithRecipients>
  /** Adds recipients to an active share, each with their own link, until the same date as the others. */
  addRecipients: (
    user: AuthUser,
    shareId: string,
    recipients: RecipientInput[],
  ) => Promise<IssuedShare>
  revoke: (user: AuthUser, shareId: string) => Promise<void>
  revokeRecipient: (user: AuthUser, recipientId: string) => Promise<void>
  /** Links locked by wrong passwords in the last day. */
  listLocked: (user: AuthUser) => Promise<LockedLink[]>
  listRequests: (user: AuthUser) => Promise<PendingAccessRequest[]>
  /** Gives its author a link: until the date of the share they asked from, or for `expiresInDays` days of their own. */
  acceptRequest: (
    user: AuthUser,
    requestId: string,
    expiresInDays: number | null,
  ) => Promise<IssuedShare>
  /** Refuses a request and erases its author. */
  refuseRequest: (user: AuthUser, requestId: string) => Promise<void>
  /** Personal link, usable or expired, or `null` when it is unknown or was cut. */
  open: (token: string) => Promise<OpenedLink | null>
  /** Whether the device token proves that this device already entered the recipient's password. */
  isUnlocked: (access: RecipientAccess, deviceToken: string | undefined) => boolean
  /** Checks a password entered on a link; 5 failures from one client address lock that address only. */
  unlock: (
    access: RecipientAccess,
    password: string,
    clientAddress: string,
  ) => Promise<SharePasswordResult>
  passwordPage: (
    access: RecipientAccess,
    options: { wrongPassword: boolean; requestUrl: string },
  ) => Promise<string>
  /** Shared CV as a page; counts a view. */
  renderPage: (
    access: RecipientAccess,
    options: { downloadUrl: string; requestUrl: string; userAgent: string | null },
  ) => Promise<string>
  /** Shared CV as a PDF bearing the name of its recipient; `ForbiddenError` when the share does not allow it. */
  renderPdf: (access: RecipientAccess, userAgent: string | null) => Promise<Uint8Array>
  requestPage: (options: RequestPageOptions) => Promise<string>
  /** Keeps an access request; `false` when too many already wait on the share. */
  requestAccess: (access: RecipientAccess, requester: AccessRequester) => Promise<boolean>
  messagePage: (options: MessagePageOptions) => Promise<string>
}

/** Creates the service of the shares. */
export const createShareService = (
  shares: ShareRepository,
  versions: Pick<VersionRepository, 'findById' | 'consultantState' | 'findContact'>,
  dependencies: { rendering: ShareRendering; crypto: ShareCrypto; now?: () => Date },
): ShareService => {
  const { rendering, crypto } = dependencies
  const now = dependencies.now ?? (() => new Date())
  const contactOf = createContactReader(versions)

  /** Business engineer of a shared CV: the commercial who shared it, otherwise the author of the version. */
  const sharedContact = (access: RecipientAccess) =>
    contactOf(access.link.createdBy ?? access.version.createdBy)

  /** Version readable by the user. */
  const loadVersion = async (user: AuthUser, id: string) => {
    const version = await versions.findById(id)
    if (!version) throw new VersionNotFoundError()
    assertCanRead(user, version.consultantId)
    return version
  }

  /** Recipient with a new token and password, and the hashes of both to store. */
  const issueOne = async (recipient: RecipientInput) => {
    const token = crypto.generateToken()
    const password = crypto.generatePassword()
    const values: NewRecipient = {
      ...recipient,
      tokenHash: crypto.fingerprint(token),
      passwordHash: await crypto.hashPassword(password),
    }
    return { token, password, values }
  }
  /** Recipients with a new token and password each. */
  const issue = (recipients: RecipientInput[]) => Promise.all(recipients.map(issueOne))

  /** Links to hand over: the repository returns the recipients in the order they were given. */
  const toIssued = (
    { link, recipients }: StoredIssue,
    issued: { token: string; password: string }[],
  ): IssuedShare => ({
    expiresAt: link.expiresAt,
    allowDownload: link.allowDownload,
    recipients: issued.flatMap(({ token, password }, i) => {
      const recipient = recipients[i]
      return recipient ? [{ recipient, token, password }] : []
    }),
  })

  /** Refuses a share that expired or was revoked. */
  const refuseEnded = (link: ShareLink) => {
    if (hasEnded(link, now())) throw new ShareEndedError()
  }

  /** Checks of a write on a share, `added` being the number of recipients it gains. */
  const guards = (added = 0): ShareWriteGuards => ({
    version: withActiveConsultant(refuseArchived),
    share: (link, active) => {
      refuseEnded(link)
      if (active + added > MAX_SHARE_RECIPIENTS) throw new ShareFullError()
    },
  })

  /** Date reached in this number of days. */
  const inDays = (days: number) => new Date(now().getTime() + days * DAY_MS)

  /** Whether a personal link was neither revoked nor closed with its version, expired or not. */
  const kept = (access: RecipientAccess) =>
    !access.link.revokedAt &&
    !access.recipient.revokedAt &&
    // Archiving revokes the links; this also covers a link left active on a version archived before.
    access.version.status !== 'archived'

  return {
    create: async (user, versionId, request) => {
      assertCan(user, 'writeVersions')
      const version = await loadVersion(user, versionId)
      refuseInactive(await versions.consultantState(version.consultantId))
      refuseArchived(version)
      const issued = await issue(request.recipients)
      const stored = await shares.create(
        {
          versionId,
          expiresAt: inDays(request.expiresInDays),
          allowDownload: request.allowDownload,
          createdBy: user.id,
        },
        issued.map((i) => i.values),
        withActiveConsultant(refuseArchived),
      )
      return toIssued(stored, issued)
    },

    // The consultant sees to whom their own CV was shared (GDPR transparency); `loadVersion` keeps out
    // the versions of the other consultants.
    listByVersion: async (user, versionId) => {
      await loadVersion(user, versionId)
      return shares.listByVersion(versionId)
    },

    list: async (user, filter) => {
      if (can(user, 'readAllCvs')) return shares.list(filter)
      const consultantId = filter.consultantId ?? user.consultantId
      if (!consultantId || consultantId !== user.consultantId) throw new ForbiddenError()
      return shares.list({ ...filter, consultantId })
    },

    setExpiry: async (user, shareId, expiresAt) => {
      assertCan(user, 'writeVersions')
      if (expiresAt <= now() || expiresAt > inDays(MAX_SHARE_DAYS)) {
        throw new InvalidShareExpiryError(
          `L’accès se termine après aujourd’hui et dans ${MAX_SHARE_DAYS} jours au plus.`,
        )
      }
      const share = await shares.setExpiry(shareId, expiresAt, guards())
      if (!share) throw new ShareNotFoundError()
      return share
    },

    addRecipients: async (user, shareId, recipients) => {
      assertCan(user, 'writeVersions')
      const issued = await issue(recipients)
      const stored = await shares.addRecipients(
        shareId,
        issued.map((i) => i.values),
        guards(recipients.length),
      )
      if (!stored) throw new ShareNotFoundError()
      return toIssued(stored, issued)
    },

    revoke: async (user, shareId) => {
      assertCan(user, 'writeVersions')
      if (!(await shares.revoke(shareId, user.id))) throw new ShareNotFoundError()
    },

    revokeRecipient: async (user, recipientId) => {
      assertCan(user, 'writeVersions')
      if (!(await shares.revokeRecipient(recipientId, user.id)))
        throw new ShareRecipientNotFoundError()
    },

    listLocked: async (user) => {
      assertCan(user, 'writeVersions')
      return shares.listLocked(inDays(-1))
    },

    listRequests: async (user) => {
      assertCan(user, 'writeVersions')
      return shares.listPendingRequests()
    },

    acceptRequest: async (user, requestId, expiresInDays) => {
      assertCan(user, 'writeVersions')
      const request = await shares.findPendingRequest(requestId)
      if (!request) throw new AccessRequestNotFoundError()
      const issued = await issueOne({ name: request.name, email: request.email })
      const stored = await shares.acceptRequest(
        request,
        issued.values,
        { decidedBy: user.id, ownEnd: expiresInDays === null ? null : inDays(expiresInDays) },
        guards(1),
      )
      if (!stored) throw new AccessRequestNotFoundError()
      return toIssued(stored, [issued])
    },

    refuseRequest: async (user, requestId) => {
      assertCan(user, 'writeVersions')
      if (!(await shares.refuseRequest(requestId, user.id))) throw new AccessRequestNotFoundError()
    },

    open: async (token) => {
      const access = await shares.findRecipientByTokenHash(crypto.fingerprint(token))
      return access && kept(access) ? { access, expired: hasEnded(access.link, now()) } : null
    },

    isUnlocked: (access, deviceToken) =>
      deviceToken !== undefined && crypto.readDevice(deviceToken) === access.recipient.id,

    unlock: async (access, password, clientAddress) => {
      const { recipient } = access
      if (
        !(await shares.reservePasswordAttempt(recipient.id, clientAddress, attemptPolicy(now())))
      ) {
        return { result: 'locked' }
      }
      if (!(await crypto.verifyPassword(password, recipient.passwordHash))) {
        return { result: 'wrong' }
      }
      await shares.recordPasswordSuccess(recipient.id, clientAddress)
      return { result: 'ok', device: crypto.signDevice(recipient.id) }
    },

    passwordPage: ({ recipient, link }, { wrongPassword, requestUrl }) =>
      rendering.passwordPage({
        wrongPassword,
        requestUrl,
        initials: initialsOf(recipient.name),
        expiresOn: frenchDate(link.expiresAt),
      }),

    renderPage: async (access, { downloadUrl, requestUrl, userAgent }) => {
      const { recipient, link, version } = access
      const [, contact] = await Promise.all([
        shares.recordView(recipient.id, false, userAgent),
        sharedContact(access),
      ])
      const { content, layout } = version
      const notice = `${CONFIDENTIALITY_NOTICE} Destinataire : ${recipient.name}, jusqu’au ${frenchDate(link.expiresAt)}.`
      return rendering.page(
        { content, layout },
        {
          ...contact,
          requestUrl,
          ...(link.allowDownload
            ? { downloadUrl, notice: `${notice} Le PDF porte son nom, son e-mail et la date.` }
            : { notice }),
        },
      )
    },

    renderPdf: async (access, userAgent) => {
      const { recipient, link, version } = access
      if (!link.allowDownload) throw new ForbiddenError()
      const [, contact] = await Promise.all([
        shares.recordView(recipient.id, true, userAgent),
        sharedContact(access),
      ])
      const { content, layout } = version
      const watermark = `${recipient.name} • ${recipient.email} • ${frenchDate(now())}`
      return rendering.pdf({ content, layout }, { ...contact, watermark })
    },

    requestPage: (options) => rendering.requestPage(options),
    requestAccess: ({ recipient }, requester) =>
      shares.createRequest(recipient, requester, MAX_PENDING_REQUESTS),
    messagePage: (options) => rendering.messagePage(options),
  }
}
