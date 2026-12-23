/** Validation of the CV content and layout sent by the frontend, and JSON form of the CVs, versions and shares. */
import type { Request } from 'express'
import {
  CEFR_LEVELS,
  CV_SECTION_IDS,
  EXPERIENCE_KINDS,
  MAX_FEATURED_CATEGORIES,
  MAX_SKILL_LEVEL,
} from 'cvip_cv_render/document'
import type {
  CefrLevel,
  CvContent,
  CvLayout,
  CvSectionId,
  ExperienceKind,
} from 'cvip_cv_render/document'
import type { CvVersion } from '../entities/CvVersion.ts'
import { CV_VERSION_STATUSES } from '../entities/CvVersion.ts'
import type { ShareRecipient } from '../entities/Share.ts'
import type { ConsultantSummary, StoredCv } from '../repositories/cv.repository.ts'
import type { ShareWithRecipients, VersionListItem } from '../repositories/version.repository.ts'
import type { VersionDraft, VersionUpdate } from '../services/cv.service.ts'
import type { DiffSection } from '../services/version-diff.ts'
import type { TakenGaps } from '../services/version-resync.ts'
import { validationError } from '../utils/api-error.ts'
import {
  parseDate as optionalDate,
  parseEmail,
  parseEnum,
  parseInteger,
  parseList,
  parseMarkdown as markdown,
  parseName as name,
  parseObject as object,
  parseUuid,
  rejectUnknownKeys,
} from '../utils/validation.ts'

const MAX_ITEMS = 100

/** List of at most `MAX_ITEMS` entries. */
const list = (value: unknown, path: string): unknown[] => parseList(value, path, MAX_ITEMS)

/** Optional single-line text, `null` when empty. */
const optionalName = (value: unknown, path: string): string | null => {
  if (value === null || value === undefined || value === '') return null
  return name(value, path)
}

/** Integer between `min` and `max`, or `null`. */
const optionalInt = (value: unknown, path: string, min: number, max: number): number | null => {
  if (value === null || value === undefined) return null
  return parseInteger(value, path, min, max)
}

/** Kind of an experience, a mission when not given. */
const experienceKind = (value: unknown, path: string): ExperienceKind =>
  value === null || value === undefined ? 'mission' : parseEnum(value, path, EXPERIENCE_KINDS)

/** Mark of an entry a version hides, omitted when it is shown. */
const hiddenFlag = (value: unknown): { hidden?: true } => (value === true ? { hidden: true } : {})

/** CV content (`identity` fields come from the consultant record and are ignored for the master CV; the master CV does not store `hidden` either, and a skill category always comes from the referential). */
export const parseCvContent = (value: unknown): CvContent => {
  const body = object(value, 'content')
  return {
    firstName: optionalName(body.first_name, 'first_name') ?? '',
    lastName: optionalName(body.last_name, 'last_name') ?? '',
    jobTitle: optionalName(body.job_title, 'job_title') ?? '',
    yearsOfExperience: optionalInt(body.years_of_experience, 'years_of_experience', 0, 60),
    photoUrl: null,
    summary: markdown(body.summary, 'summary'),
    aiExpertise: markdown(body.ai_expertise, 'ai_expertise'),
    skills: list(body.skills ?? [], 'skills').map((item, i) => {
      const skill = object(item, `skills[${i}]`)
      return {
        name: name(skill.name, `skills[${i}].name`),
        category: optionalName(skill.category, `skills[${i}].category`),
        level: optionalInt(skill.level, `skills[${i}].level`, 1, MAX_SKILL_LEVEL),
        years: optionalInt(skill.years, `skills[${i}].years`, 0, 60),
        ...hiddenFlag(skill.hidden),
      }
    }),
    languages: list(body.languages ?? [], 'languages').map((item, i) => {
      const language = object(item, `languages[${i}]`)
      const code = language.code
      if (typeof code !== 'string' || !/^[a-z]{2}$/.test(code)) {
        throw validationError(`languages[${i}].code doit être un code ISO 639-1`)
      }
      if (!(CEFR_LEVELS as readonly unknown[]).includes(language.level)) {
        throw validationError(`languages[${i}].level doit être un niveau CECRL`)
      }
      return { code, level: language.level as CefrLevel }
    }),
    education: list(body.education ?? [], 'education').map((item, i) => {
      const education = object(item, `education[${i}]`)
      return {
        degree: name(education.degree, `education[${i}].degree`),
        school: optionalName(education.school, `education[${i}].school`),
        year: optionalInt(education.year, `education[${i}].year`, 1950, 2100),
      }
    }),
    certifications: list(body.certifications ?? [], 'certifications').map((item, i) => {
      const certification = object(item, `certifications[${i}]`)
      const obtainedOn = optionalDate(certification.obtained_on, `certifications[${i}].obtained_on`)
      const expiresOn = optionalDate(certification.expires_on, `certifications[${i}].expires_on`)
      // Same rule as the database constraint, checked here to name the field in the error.
      if (obtainedOn && expiresOn && expiresOn < obtainedOn) {
        throw validationError(
          `certifications[${i}].expires_on ne peut pas précéder la date d’obtention`,
        )
      }
      return {
        title: name(certification.title, `certifications[${i}].title`),
        organization: optionalName(certification.organization, `certifications[${i}].organization`),
        obtainedOn,
        expiresOn,
      }
    }),
    experiences: list(body.experiences ?? [], 'experiences').map((item, i) => {
      const experience = object(item, `experiences[${i}]`)
      const startDate = optionalDate(experience.start_date, `experiences[${i}].start_date`)
      if (!startDate) throw validationError(`experiences[${i}].start_date est obligatoire`)
      return {
        kind: experienceKind(experience.kind, `experiences[${i}].kind`),
        company: name(experience.company, `experiences[${i}].company`),
        title: name(experience.title, `experiences[${i}].title`),
        startDate,
        endDate: optionalDate(experience.end_date, `experiences[${i}].end_date`),
        description: markdown(experience.description, `experiences[${i}].description`),
        skills: list(experience.skills ?? [], `experiences[${i}].skills`).map((skill, j) =>
          name(skill, `experiences[${i}].skills[${j}]`),
        ),
        ...hiddenFlag(experience.hidden),
      }
    }),
    sectors: list(body.sectors ?? [], 'sectors').map((sector, i) => name(sector, `sectors[${i}]`)),
    interests: markdown(body.interests, 'interests'),
  }
}

/** Version layout: order and hidden sections taken from the known sections, skill categories put forward, anonymization flag. */
export const parseCvLayout = (value: unknown): CvLayout => {
  const body = object(value, 'layout')
  /** Known section identifiers of a list, without duplicates. */
  const sections = (input: unknown, path: string): CvSectionId[] => {
    const ids = list(input ?? [], path)
    if (!ids.every((id): id is CvSectionId => CV_SECTION_IDS.includes(id as CvSectionId))) {
      throw validationError(`${path} contient une rubrique inconnue`)
    }
    return [...new Set(ids)]
  }
  const order = sections(body.order, 'layout.order')
  // A section missing from the order is appended, so it can never disappear by mistake.
  for (const id of CV_SECTION_IDS) if (!order.includes(id)) order.push(id)
  const featuredCategories = [
    ...new Set(
      list(body.featured_categories ?? [], 'layout.featured_categories').map((category, i) =>
        name(category, `layout.featured_categories[${i}]`),
      ),
    ),
  ]
  if (featuredCategories.length > MAX_FEATURED_CATEGORIES) {
    throw validationError(
      `layout.featured_categories : au plus ${MAX_FEATURED_CATEGORIES} catégories mises en avant`,
    )
  }
  return {
    order,
    hidden: sections(body.hidden, 'layout.hidden'),
    featuredCategories,
    anonymized: body.anonymized === true,
  }
}

/** JSON of a CV content, in the API snake_case. */
export const toCvContentResponse = (content: CvContent) => ({
  first_name: content.firstName,
  last_name: content.lastName,
  job_title: content.jobTitle,
  years_of_experience: content.yearsOfExperience,
  summary: content.summary,
  ai_expertise: content.aiExpertise,
  skills: content.skills.map(({ referentialIds: _referentialIds, ...skill }) => skill),
  languages: content.languages,
  education: content.education,
  certifications: content.certifications.map((c) => ({
    title: c.title,
    organization: c.organization,
    obtained_on: c.obtainedOn,
    expires_on: c.expiresOn,
  })),
  experiences: content.experiences.map((e) => ({
    kind: e.kind,
    company: e.company,
    title: e.title,
    start_date: e.startDate,
    end_date: e.endDate,
    description: e.description,
    skills: e.skills,
    ...(e.hidden ? { hidden: true } : {}),
  })),
  sectors: content.sectors,
  interests: content.interests,
})

/** Client of a version, `null` for none. */
const clientId = (value: unknown): string | null =>
  value === null || value === undefined ? null : parseUuid(value, 'client_id')

/** Most differences decided at once: every item of every list of a CV, taken from both sides. */
const MAX_GAPS = 1500

/** Identifiers of differences with the master CV. */
const gapIds = (value: unknown, path: string): string[] =>
  parseList(value, path, MAX_GAPS).map((id, i) => {
    if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id)) {
      throw validationError(`${path}[${i}] n’est pas un identifiant d’écart`)
    }
    return id
  })

/** Name and client of a body, each optional. */
const parseNaming = (
  body: Record<string, unknown>,
): { name?: string; clientId?: string | null } => ({
  ...(body.name === undefined ? {} : { name: name(body.name, 'name') }),
  ...(body.client_id === undefined ? {} : { clientId: clientId(body.client_id) }),
})

/** Content and layout of a body, each optional and validated as when saved. */
const parseDraft = (body: Record<string, unknown>): VersionDraft => ({
  ...(body.content === undefined ? {} : { content: parseCvContent(body.content) }),
  ...(body.layout === undefined ? {} : { layout: parseCvLayout(body.layout) }),
})

/** Version update: name, status, client, content, layout and differences decided, each optional. */
export const getVersionUpdate = (req: Request): VersionUpdate => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['name', 'status', 'client_id', 'content', 'layout', 'settled_gaps'])
  const update: VersionUpdate = { ...parseNaming(body), ...parseDraft(body) }
  if (body.status !== undefined) {
    update.status = parseEnum(body.status, 'status', CV_VERSION_STATUSES)
  }
  if (body.settled_gaps !== undefined) {
    update.settledGaps = gapIds(body.settled_gaps, 'settled_gaps')
  }
  return update
}

/** Unsaved content and layout of a version to preview. */
export const getVersionDraft = (req: Request): VersionDraft => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['content', 'layout'])
  return parseDraft(body)
}

/** Differences to take into a version, and its unsaved content and layout if any. */
export const getResyncRequest = (req: Request): VersionDraft & { take: string[] } => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['content', 'layout', 'take'])
  return { ...parseDraft(body), take: gapIds(body.take, 'take') }
}

/** Date of last change of the master CV as the caller read it. */
export const getReadCvDate = (req: Request): Date => {
  const value = object(req.body ?? {}, 'body').updated_at
  const date = new Date(typeof value === 'string' ? value : Number.NaN)
  if (Number.isNaN(date.getTime())) throw validationError('updated_at doit être une date ISO 8601')
  return date
}

/** Name and client of a new version. */
export const getNewVersion = (req: Request): { name: string; clientId: string | null } => {
  const body = object(req.body ?? {}, 'body')
  return { name: name(body.name, 'name'), clientId: clientId(body.client_id) }
}

/** Name and client of the copy of a version, each kept from the original when not given. */
export const getVersionCopy = (req: Request): { name?: string; clientId?: string | null } => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['name', 'client_id'])
  return parseNaming(body)
}

/** Most recipients of one share: each one costs a password hash, computed while the request waits. */
export const MAX_SHARE_RECIPIENTS = 20

/** Share creation: recipients, validity in days (30 by default, 90 at most) and PDF download. */
export const getShareRequest = (
  req: Request,
): {
  recipients: { name: string; email: string }[]
  expiresInDays: number
  allowDownload: boolean
} => {
  const body = object(req.body ?? {}, 'body')
  const recipients = list(body.recipients, 'recipients').map((item, i) => {
    const recipient = object(item, `recipients[${i}]`)
    return {
      name: name(recipient.name, `recipients[${i}].name`),
      email: parseEmail(recipient.email, `recipients[${i}].email`),
    }
  })
  if (recipients.length === 0) throw validationError('Au moins un destinataire est requis')
  if (recipients.length > MAX_SHARE_RECIPIENTS) {
    throw validationError(`Au plus ${MAX_SHARE_RECIPIENTS} destinataires par partage`)
  }
  return {
    recipients,
    expiresInDays: optionalInt(body.expires_in_days, 'expires_in_days', 1, 90) ?? 30,
    allowDownload: body.allow_download === true,
  }
}

/** JSON of a version layout, in the API snake_case. */
export const toCvLayoutResponse = (layout: CvLayout) => ({
  order: layout.order,
  hidden: layout.hidden,
  featured_categories: layout.featuredCategories,
  anonymized: layout.anonymized,
})

/** Master CV as JSON, with the dates of its last change and of its last confirmation, and whether its consultant is still active. */
export const toMasterCvResponse = (cv: StoredCv) => ({
  content: toCvContentResponse(cv.content),
  updated_at: cv.updatedAt,
  confirmed_at: cv.confirmedAt,
  consultant_active: cv.consultantActive,
})

/** JSON of a version as listed: without its content and layout. */
export const toVersionSummaryResponse = (version: VersionListItem, outdated?: boolean) => ({
  id: version.id,
  consultant_id: version.consultantId,
  client: version.client ? { id: version.client.id, name: version.client.name } : null,
  name: version.name,
  status: version.status,
  source_updated_at: version.sourceUpdatedAt,
  // Only given where it was computed: the master CV changed something the version has yet to take or refuse.
  outdated,
  created_at: version.createdAt,
  updated_at: version.updatedAt,
})

/** JSON of a version, with its content and layout; `outdated` and `consultant_active` only where they were computed. */
export const toVersionResponse = (
  version: CvVersion,
  outdated?: boolean,
  consultantActive?: boolean,
) => ({
  ...toVersionSummaryResponse(version, outdated),
  consultant_active: consultantActive,
  content: toCvContentResponse(version.content),
  layout: toCvLayoutResponse(version.layout),
})

/** JSON of the differences between a version and the master CV. */
export const toVersionDiffResponse = (sections: DiffSection[]) => ({
  sections: sections.map(({ section, entries }) => ({
    section,
    entries: entries.map(({ startDate, ...entry }) => ({ ...entry, start_date: startDate })),
  })),
})

/** JSON of a version once differences were taken into it, not saved, with the categories it no longer puts forward. */
export const toResyncResponse = (taken: TakenGaps) => ({
  content: toCvContentResponse(taken.content),
  layout: toCvLayoutResponse(taken.layout),
  removed_featured_categories: taken.removedCategories,
})

/** JSON of a consultant as listed for the commercial team. */
export const toConsultantResponse = (consultant: ConsultantSummary) => ({
  id: consultant.id,
  first_name: consultant.firstName,
  last_name: consultant.lastName,
  job_title: consultant.jobTitle,
  cv_updated_at: consultant.cvUpdatedAt,
  cv_confirmed_at: consultant.cvConfirmedAt,
  active: consultant.active,
  skills: consultant.skills,
})

/** JSON of a new share; each token and password appear only in this response. */
export const toIssuedShareResponse = (share: {
  expiresAt: Date
  allowDownload: boolean
  recipients: { recipient: ShareRecipient; token: string; password: string }[]
}) => ({
  expires_at: share.expiresAt,
  allow_download: share.allowDownload,
  recipients: share.recipients.map(({ recipient, token, password }) => ({
    id: recipient.id,
    name: recipient.name,
    email: recipient.email,
    path: `/p/${token}`,
    password,
  })),
})

/** JSON of a share, its recipients and their views. */
export const toShareResponse = (share: ShareWithRecipients) => ({
  id: share.id,
  expires_at: share.expiresAt,
  allow_download: share.allowDownload,
  revoked_at: share.revokedAt,
  created_at: share.createdAt,
  recipients: share.recipients.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    revoked_at: r.revokedAt,
    views: r.views,
    downloads: r.downloads,
    last_viewed_at: r.lastViewedAt,
  })),
})
