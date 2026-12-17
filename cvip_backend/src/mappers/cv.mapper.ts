/** Validation of the CV content and layout sent by the frontend, and JSON form of the CVs, versions and shares. */
import type { Request } from 'express'
import {
  CEFR_LEVELS,
  CV_SECTION_IDS,
  EXPERIENCE_KINDS,
  MAX_FEATURED_CATEGORIES,
  MAX_FEATURED_SKILLS,
  MAX_SKILL_LEVEL,
} from 'cvip_cv_render/document'
import type {
  CefrLevel,
  CvContent,
  CvLayout,
  CvSectionId,
  ExperienceKind,
} from 'cvip_cv_render/document'
import type { CvVersion, CvVersionStatus } from '../entities/CvVersion.ts'
import { CV_VERSION_STATUSES } from '../entities/CvVersion.ts'
import type { ShareRecipient } from '../entities/Share.ts'
import type { ConsultantSummary, StoredCv } from '../repositories/cv.repository.ts'
import type { ShareWithRecipients, VersionSummary } from '../repositories/version.repository.ts'
import { validationError } from '../utils/api-error.ts'
import {
  parseEmail,
  parseEnum,
  parseName as name,
  parseObject as object,
  rejectUnknownKeys,
} from '../utils/validation.ts'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_ITEMS = 100

/** List of at most `MAX_ITEMS` entries. */
const list = (value: unknown, path: string): unknown[] => {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) {
    throw validationError(`${path} doit être une liste d'au plus ${MAX_ITEMS} éléments`)
  }
  return value
}

/** Optional single-line text, `null` when empty. */
const optionalName = (value: unknown, path: string): string | null => {
  if (value === null || value === undefined || value === '') return null
  return name(value, path)
}

/** Limited Markdown text: line breaks kept, HTML refused (the database refuses it too). */
const markdown = (value: unknown, path: string): string => {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string' || value.length > 10_000) throw validationError(`${path} invalide`)
  if (/<[A-Za-z!/?]/.test(value)) throw validationError(`${path} ne doit pas contenir de HTML`)
  return value.trim()
}

/** Integer between `min` and `max`, or `null`. */
const optionalInt = (value: unknown, path: string, min: number, max: number): number | null => {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw validationError(`${path} doit être un entier entre ${min} et ${max}`)
  }
  return value
}

/** `YYYY-MM-DD` date, or `null`. */
const optionalDate = (value: unknown, path: string): string | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string' || !DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
    throw validationError(`${path} doit être une date AAAA-MM-JJ`)
  }
  return value
}

/** Kind of an experience, a mission when not given. */
const experienceKind = (value: unknown, path: string): ExperienceKind =>
  value === null || value === undefined ? 'mission' : parseEnum(value, path, EXPERIENCE_KINDS)

/** Optional boolean flag of an entry (`hidden`, `featured`), omitted when false. */
const flag = <K extends string>(key: K, value: unknown) =>
  (value === true ? { [key]: true } : {}) as Partial<Record<K, true>>

/** CV content (`identity` fields come from the consultant record and are ignored for the master CV; the master CV does not store `hidden` and `featured` either, and a skill category always comes from the referential). */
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
        ...flag('hidden', skill.hidden),
        // A hidden skill is not on the CV, so it cannot be put forward either.
        ...flag('featured', skill.hidden !== true && skill.featured),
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
        ...flag('hidden', experience.hidden),
      }
    }),
    sectors: list(body.sectors ?? [], 'sectors').map((sector, i) => name(sector, `sectors[${i}]`)),
    interests: markdown(body.interests, 'interests'),
  }
}

/** CV content of a version: as `parseCvContent`, with at most `MAX_FEATURED_SKILLS` skills put forward. */
export const parseVersionContent = (value: unknown): CvContent => {
  const content = parseCvContent(value)
  if (content.skills.filter((skill) => skill.featured).length > MAX_FEATURED_SKILLS) {
    throw validationError(`skills : au plus ${MAX_FEATURED_SKILLS} compétences mises en avant`)
  }
  return content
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
  skills: content.skills,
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

/** Version update: name, status, content and layout, each optional. */
export const getVersionUpdate = (
  req: Request,
): { name?: string; status?: CvVersionStatus; content?: CvContent; layout?: CvLayout } => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['name', 'status', 'content', 'layout'])
  const update: ReturnType<typeof getVersionUpdate> = {}
  if (body.name !== undefined) update.name = name(body.name, 'name')
  if (body.status !== undefined) {
    update.status = parseEnum(body.status, 'status', CV_VERSION_STATUSES)
  }
  if (body.content !== undefined) update.content = parseVersionContent(body.content)
  if (body.layout !== undefined) update.layout = parseCvLayout(body.layout)
  return update
}

/** Unsaved content and layout of a version to preview, each optional and validated as when saved. */
export const getVersionDraft = (req: Request): { content?: CvContent; layout?: CvLayout } => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['content', 'layout'])
  const draft: ReturnType<typeof getVersionDraft> = {}
  if (body.content !== undefined) draft.content = parseVersionContent(body.content)
  if (body.layout !== undefined) draft.layout = parseCvLayout(body.layout)
  return draft
}

/** Options of a resynchronization: whether the master title, summary and AI expertise replace the version's. */
export const getResyncOptions = (req: Request): { includeTexts: boolean } => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['include_texts'])
  if (body.include_texts !== undefined && typeof body.include_texts !== 'boolean') {
    throw validationError('include_texts doit être un booléen')
  }
  return { includeTexts: body.include_texts === true }
}

/** Date of last change of the master CV as the caller read it. */
export const getReadCvDate = (req: Request): Date => {
  const value = object(req.body ?? {}, 'body').updated_at
  const date = new Date(typeof value === 'string' ? value : Number.NaN)
  if (Number.isNaN(date.getTime())) throw validationError('updated_at doit être une date ISO 8601')
  return date
}

/** Name of a new version. */
export const getVersionName = (req: Request): string =>
  name(object(req.body ?? {}, 'body').name, 'name')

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
export const toVersionSummaryResponse = (version: VersionSummary, outdated?: boolean) => ({
  id: version.id,
  consultant_id: version.consultantId,
  name: version.name,
  status: version.status,
  source_updated_at: version.sourceUpdatedAt,
  // Only given where it was computed: the version no longer matches the master CV and can be resynchronized.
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
