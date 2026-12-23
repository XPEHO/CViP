/** Master CV and commercial versions: business rules and access rights per role. */
import type { CvContact, CvContent, CvDocument, CvLayout } from 'cvip_cv_render/document'
import type { CvVersion, CvVersionStatus } from '../entities/CvVersion.ts'
import type {
  ConsultantFilter,
  ConsultantSummary,
  CvRepository,
  StoredCv,
} from '../repositories/cv.repository.ts'
import type { VersionListItem, VersionRepository } from '../repositories/version.repository.ts'
import { ForbiddenError } from './auth.errors.ts'
import { assertCan, assertCanRead } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import { createContactReader } from './contact.ts'
import {
  CvConflictError,
  ConsultantNotFoundError,
  UnknownSectorError,
  VersionLockedError,
  VersionNotArchivedError,
  VersionNotFoundError,
} from './cv.errors.ts'
import { can } from './permissions.ts'
import { refuseInactive, withActiveConsultant } from './version-guards.ts'
import type { StoredGuard } from './version-guards.ts'
import { diffVersion, type DiffSection } from './version-diff.ts'
import { isOutdated, settleGaps, takeGaps } from './version-resync.ts'
import type { TakenGaps } from './version-resync.ts'

/** Rendering of the CVs (HTML page and PDF) and layout given to a new version. */
export interface CvRendering {
  defaultLayout: CvLayout
  page: (document: CvDocument, options: { contact?: CvContact; fonts?: boolean }) => Promise<string>
  pdf: (document: CvDocument, options: { contact?: CvContact }) => Promise<Uint8Array>
}

/** Changes of a version, each optional. */
export interface VersionUpdate {
  name?: string
  status?: CvVersionStatus
  clientId?: string | null
  content?: CvContent
  layout?: CvLayout
  /** Differences decided, taken or refused: they no longer count. */
  settledGaps?: string[]
}

/** Content and layout of a version being edited, not saved yet. */
export interface VersionDraft {
  content?: CvContent
  layout?: CvLayout
}

/** Whether the client keeps what it received: a sent or archived version no longer changes. */
const isLocked = (version: Pick<CvVersion, 'status'>) =>
  version.status === 'sent' || version.status === 'archived'

/** Whether the changes go beyond what a sent or archived version still allows: its name, and sent → archived. */
const breaksLock = (stored: CvVersion, changes: VersionUpdate) => {
  if (!isLocked(stored)) return false
  if (changes.content !== undefined || changes.layout !== undefined) return true
  if (changes.settledGaps !== undefined) return true
  if (changes.clientId !== undefined && changes.clientId !== stored.clientId) return true
  if (changes.status === undefined || changes.status === stored.status) return false
  return !(stored.status === 'sent' && changes.status === 'archived')
}

/** Refuses a change of a locked version; also run by the repository under the lock of the row. */
const refuseLockedChange =
  (changes: VersionUpdate): StoredGuard =>
  (stored) => {
    if (breaksLock(stored, changes)) throw new VersionLockedError()
  }

/** Refuses any change of a sent or archived version. */
const refuseLocked: StoredGuard = (stored) => {
  if (isLocked(stored)) throw new VersionLockedError()
}

/** Refuses the deletion of a version that is not archived. */
const refuseNotArchived: StoredGuard = (stored) => {
  if (stored.status !== 'archived') throw new VersionNotArchivedError()
}

/** Content sent for a version, each skill with its identifiers in the referential: those of the stored version, otherwise those of the master CV. */
const withReferentialIds = (
  content: CvContent,
  stored: CvContent,
  master: CvContent,
): CvContent => {
  // The stored version comes last, to win over a master CV that now gives its name to another skill.
  const ids = new Map(
    [...master.skills, ...stored.skills].flatMap((s) =>
      s.referentialIds ? [[s.name.toLowerCase(), s.referentialIds] as const] : [],
    ),
  )
  return {
    ...content,
    skills: content.skills.map((skill) => {
      const referentialIds = ids.get(skill.name.toLowerCase())
      return referentialIds ? { ...skill, referentialIds } : skill
    }),
  }
}

/** Category of each skill of a CV, by lowercase name. */
const categoriesOf = (cv: CvContent) =>
  new Map(cv.skills.map((skill) => [skill.name.toLowerCase(), skill.category]))

/**
 * Content sent for a version, each skill in a category that comes from the referential: the one the master CV
 * now gives when it is the one sent, otherwise the one the stored version holds.
 */
const withKnownCategories = (
  content: CvContent,
  stored: CvContent,
  master: CvContent,
): CvContent => {
  const [held, current] = [categoriesOf(stored), categoriesOf(master)]
  return {
    ...content,
    skills: content.skills.map((skill) => {
      const key = skill.name.toLowerCase()
      const known = skill.category !== null && skill.category === current.get(key)
      return { ...skill, category: known ? skill.category : (held.get(key) ?? null) }
    }),
  }
}

/** Languages of a master CV as it keeps them: each code once, with the last level given. */
const uniqueLanguages = (content: CvContent) => [
  ...new Map(content.languages.map((language) => [language.code, language])).values(),
]

/** A version, whether it is outdated and whether its consultant is still active (no write is accepted otherwise). */
export interface ReadVersion {
  version: CvVersion
  outdated: boolean
  consultantActive: boolean
}

/** Service of the CVs and versions. */
export interface CvService {
  /** Consultants matching `q`; the deactivated ones only on request, for the HR and the administrators. */
  listConsultants: (user: AuthUser, filter: ConsultantFilter) => Promise<ConsultantSummary[]>
  getMasterCv: (user: AuthUser, consultantId: string) => Promise<StoredCv>
  saveMasterCv: (user: AuthUser, consultantId: string, content: CvContent) => Promise<StoredCv>
  /** Declares still accurate the master CV last changed at `updatedAt`; returns the date of the confirmation. */
  confirmMasterCv: (user: AuthUser, consultantId: string, updatedAt: Date) => Promise<Date>
  renderMasterCv: (user: AuthUser, consultantId: string) => Promise<string>
  /** Rendering of the master CV as it would be once `content` is saved; writes nothing. */
  renderMasterCvDraft: (user: AuthUser, consultantId: string, content: CvContent) => Promise<string>
  /** Versions of a consultant, each with whether it is outdated. */
  listVersions: (
    user: AuthUser,
    consultantId: string,
  ) => Promise<(VersionListItem & { outdated: boolean })[]>
  createVersion: (
    user: AuthUser,
    consultantId: string,
    values: { name: string; clientId: string | null },
  ) => Promise<CvVersion>
  /** A version, with what its reader has to know of it. */
  getVersion: (user: AuthUser, id: string) => Promise<ReadVersion>
  /** Changes a version, and tells whether differences with the master CV are left to decide. */
  updateVersion: (user: AuthUser, id: string, values: VersionUpdate) => Promise<ReadVersion>
  /** Copy of a version as a draft; its name and client are those of the original unless given. */
  duplicateVersion: (
    user: AuthUser,
    id: string,
    copy: { name?: string; clientId?: string | null },
  ) => Promise<CvVersion>
  /** Deletes an archived version, with its shares and the history of their views. */
  deleteVersion: (user: AuthUser, id: string) => Promise<void>
  /** Takes the chosen differences into a version as it is being edited; writes nothing, an update saves them. */
  resyncVersion: (
    user: AuthUser,
    id: string,
    request: VersionDraft & { take: string[] },
  ) => Promise<TakenGaps>
  /** What changed in the master CV that a version has yet to take or refuse, section by section; nothing is written. */
  diffVersion: (user: AuthUser, id: string) => Promise<DiffSection[]>
  renderVersion: (user: AuthUser, id: string) => Promise<string>
  /** Rendering of a version as it would be once `draft` is saved; writes nothing, and a locked version shows what it holds. */
  renderVersionDraft: (user: AuthUser, id: string, draft: VersionDraft) => Promise<string>
  versionPdf: (user: AuthUser, id: string) => Promise<{ pdf: Uint8Array; version: CvVersion }>
}

/** Creates the service of the CVs and versions. */
export const createCvService = (
  cvs: CvRepository,
  versions: VersionRepository,
  dependencies: {
    resolveSkill: (name: string) => Promise<string>
    rendering: CvRendering
  },
): CvService => {
  const { resolveSkill, rendering } = dependencies
  const contactOf = createContactReader(versions)

  /** Throws unless the user may change the master CV of this consultant. */
  const assertCanEditMasterCv = (user: AuthUser, consultantId: string) => {
    // The consultant maintains their own CV; the commercial team works on versions only.
    if (user.consultantId !== consultantId && !can(user, 'editAnyMasterCv'))
      throw new ForbiddenError()
  }
  /** Referential sectors named by the CV, each once and in its order, or `UnknownSectorError`. */
  const findKnownSectors = async (consultantId: string, content: CvContent) => {
    const known = await cvs.findSectors(consultantId, content.sectors)
    const sectors = content.sectors.map((name) => {
      const sector = known.get(name.toLowerCase())
      if (!sector) throw new UnknownSectorError(name)
      return sector
    })
    return [...new Set(sectors)]
  }
  /** Master CV of a consultant, or `ConsultantNotFoundError`. */
  const loadCv = async (consultantId: string) => {
    const cv = await cvs.load(consultantId)
    if (!cv) throw new ConsultantNotFoundError()
    return cv
  }
  /** Version readable by the user. */
  const loadVersion = async (user: AuthUser, id: string) => {
    const version = await versions.findById(id)
    if (!version) throw new VersionNotFoundError()
    assertCanRead(user, version.consultantId)
    return version
  }
  /** Version readable by the user, whose consultant is still active: the first check of every write. */
  const loadWritableVersion = async (user: AuthUser, id: string) => {
    const version = await loadVersion(user, id)
    refuseInactive(await versions.consultantState(version.consultantId))
    return version
  }
  /** Content typed for a version, as a save would store its categories; the master CV is only read for a category the version does not hold. */
  const withCheckedCategories = async (content: CvContent, stored: CvVersion) => {
    const held = categoriesOf(stored.content)
    const known = content.skills.every(
      ({ name, category }) => category === (held.get(name.toLowerCase()) ?? null),
    )
    if (known) return content
    const master = await loadCv(stored.consultantId)
    return withKnownCategories(content, stored.content, master.content)
  }
  /**
   * What the version is compared to once differences are decided: the whole master CV when none is left, otherwise
   * the former content with those differences settled.
   */
  const settledSource = (
    master: StoredCv,
    stored: CvVersion,
    content: CvContent,
    settledGaps: string[],
  ): Partial<Pick<CvVersion, 'sourceContent' | 'sourceUpdatedAt'>> => {
    const sourceContent = settleGaps(master.content, stored.sourceContent, settledGaps)
    return isOutdated(master.content, { content, sourceContent })
      ? { sourceContent }
      : { sourceContent: master.content, sourceUpdatedAt: master.updatedAt }
  }
  /** Identifier of each skill name of the CV, resolved (or created) in the referential. */
  const resolveSkills = async (content: CvContent) => {
    const names = [
      ...new Set([
        ...content.skills.map((s) => s.name),
        ...content.experiences.flatMap((e) => e.skills),
      ]),
    ]
    // The referential resolves concurrent creations of the same name: the names are resolved together.
    const ids = await Promise.all(names.map(resolveSkill))
    return new Map(names.map((name, i) => [name, ids[i] ?? '']))
  }

  return {
    listConsultants: async (user, filter) => {
      assertCan(user, 'readAllCvs')
      if (filter.includeInactive) assertCan(user, 'manageAccounts')
      return cvs.listConsultants(filter)
    },

    getMasterCv: async (user, consultantId) => {
      assertCanRead(user, consultantId)
      return loadCv(consultantId)
    },

    saveMasterCv: async (user, consultantId, content) => {
      assertCanEditMasterCv(user, consultantId)
      const [skillIds, sectors] = await Promise.all([
        resolveSkills(content),
        findKnownSectors(consultantId, content),
      ])
      const sectorIds = sectors.map((sector) => sector.id)
      const kept = { ...content, languages: uniqueLanguages(content) }
      const saved = await cvs.save(consultantId, kept, { skillIds, sectorIds })
      if (!saved) throw new ConsultantNotFoundError()
      // Read back: the response gives the canonical names of the referentials, as the next read will.
      return loadCv(consultantId)
    },

    confirmMasterCv: async (user, consultantId, updatedAt) => {
      assertCanEditMasterCv(user, consultantId)
      const confirmedAt = await cvs.confirm(consultantId, updatedAt)
      if (!confirmedAt) throw new ConsultantNotFoundError()
      if (confirmedAt === 'changed') throw new CvConflictError()
      return confirmedAt
    },

    renderMasterCv: async (user, consultantId) => {
      assertCanRead(user, consultantId)
      const { content } = await loadCv(consultantId)
      return rendering.page({ content, layout: rendering.defaultLayout }, {})
    },

    renderMasterCvDraft: async (user, consultantId, content) => {
      assertCanEditMasterCv(user, consultantId)
      // No skill resolution here: it creates the unknown names in the referential.
      const [saved, sectors] = await Promise.all([
        loadCv(consultantId),
        findKnownSectors(consultantId, content),
      ])
      const draft: CvContent = {
        ...content,
        sectors: sectors.map((sector) => sector.name),
        languages: uniqueLanguages(content),
        // The name belongs to the consultant record, a save does not change it.
        firstName: saved.content.firstName,
        lastName: saved.content.lastName,
        // Hiding belongs to the versions, a save drops it.
        skills: content.skills.map(({ hidden: _hidden, ...skill }) => skill),
        experiences: content.experiences.map(({ hidden: _hidden, ...experience }) => experience),
      }
      return rendering.page({ content: draft, layout: rendering.defaultLayout }, {})
    },

    listVersions: async (user, consultantId) => {
      assertCanRead(user, consultantId)
      const [master, list] = await Promise.all([
        loadCv(consultantId),
        versions.listByConsultant(consultantId),
      ])
      return list.map((version) => ({ ...version, outdated: isOutdated(master.content, version) }))
    },

    createVersion: async (user, consultantId, { name, clientId }) => {
      assertCan(user, 'writeVersions')
      const { content, updatedAt } = await loadCv(consultantId)
      return versions.create(
        {
          consultantId,
          clientId,
          name,
          content,
          layout: rendering.defaultLayout,
          sourceContent: content,
          sourceUpdatedAt: updatedAt,
          createdBy: user.id,
        },
        refuseInactive,
      )
    },

    getVersion: async (user, id) => {
      const version = await loadVersion(user, id)
      const master = await loadCv(version.consultantId)
      return {
        version,
        outdated: isOutdated(master.content, version),
        consultantActive: master.consultantActive,
      }
    },

    updateVersion: async (user, id, values) => {
      assertCan(user, 'writeVersions')
      const stored = await loadWritableVersion(user, id)
      const guard = refuseLockedChange(values)
      guard(stored)
      const master = await loadCv(stored.consultantId)
      const { settledGaps, ...changes } = values
      if (changes.content) {
        const known = withKnownCategories(changes.content, stored.content, master.content)
        changes.content = withReferentialIds(known, stored.content, master.content)
      }
      const source = settledGaps
        ? settledSource(master, stored, changes.content ?? stored.content, settledGaps)
        : {}
      const version = await versions.update(
        id,
        { ...changes, ...source },
        withActiveConsultant(guard),
        user.id,
      )
      if (!version) throw new VersionNotFoundError()
      return {
        version,
        outdated: isOutdated(master.content, version),
        consultantActive: master.consultantActive,
      }
    },

    duplicateVersion: async (user, id, copy) => {
      assertCan(user, 'writeVersions')
      const version = await loadWritableVersion(user, id)
      return versions.create(
        {
          consultantId: version.consultantId,
          clientId: copy.clientId === undefined ? version.clientId : copy.clientId,
          name: copy.name ?? `${version.name} (copie)`,
          content: version.content,
          layout: version.layout,
          sourceContent: version.sourceContent,
          sourceUpdatedAt: version.sourceUpdatedAt,
          createdBy: user.id,
        },
        refuseInactive,
        version.clientId,
      )
    },

    deleteVersion: async (user, id) => {
      assertCan(user, 'writeVersions')
      refuseNotArchived(await loadWritableVersion(user, id))
      if (!(await versions.remove(id, withActiveConsultant(refuseNotArchived)))) {
        throw new VersionNotFoundError()
      }
    },

    resyncVersion: async (user, id, { take, ...draft }) => {
      assertCan(user, 'writeVersions')
      const stored = await loadWritableVersion(user, id)
      // Its links show the version live: once sent, the client keeps what was sent and a duplicate takes the changes.
      refuseLocked(stored)
      const master = await loadCv(stored.consultantId)
      const content = draft.content
        ? withReferentialIds(draft.content, stored.content, master.content)
        : stored.content
      return takeGaps(
        master.content,
        stored.sourceContent,
        { content, layout: draft.layout ?? stored.layout },
        take,
      )
    },

    diffVersion: async (user, id) => {
      const version = await loadVersion(user, id)
      const master = await loadCv(version.consultantId)
      return diffVersion(master.content, version)
    },

    renderVersion: async (user, id) => {
      const version = await loadVersion(user, id)
      const { content, layout } = version
      return rendering.page({ content, layout }, await contactOf(version.createdBy))
    },

    renderVersionDraft: async (user, id, draft) => {
      const stored = await loadVersion(user, id)
      const [consultant, contact] = await Promise.all([
        versions.consultantState(stored.consultantId),
        contactOf(stored.createdBy),
      ])
      // No write is accepted on these versions, so there is no draft to show.
      const editable = consultant.active && !isLocked(stored)
      const content =
        editable && draft.content
          ? await withCheckedCategories(draft.content, stored)
          : stored.content
      const layout = (editable && draft.layout) || stored.layout
      // Asked again at every pause of the typing, by a page that already holds the fonts.
      return rendering.page({ content, layout }, { ...contact, fonts: false })
    },

    versionPdf: async (user, id) => {
      const version = await loadVersion(user, id)
      const { content, layout } = version
      return {
        version,
        pdf: await rendering.pdf({ content, layout }, await contactOf(version.createdBy)),
      }
    },
  }
}
