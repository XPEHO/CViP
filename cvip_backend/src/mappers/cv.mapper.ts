/** Validation of the CV content and layout sent by the frontend, and JSON form of the CVs and versions. */
import type { Request } from 'express'
import {
  CEFR_LEVELS,
  CV_SECTION_IDS,
  EXPERIENCE_CONTRACTS,
  EXPERIENCE_KINDS,
  MAX_FEATURED_CATEGORIES,
  MAX_SKILL_LEVEL,
} from 'cvip_cv_render/document'
import type {
  CefrLevel,
  CvContent,
  CvLayout,
  CvSectionId,
  ExperienceContract,
  ExperienceKind,
} from 'cvip_cv_render/document'
import type { CvVersion } from '../entities/CvVersion.ts'
import { CV_VERSION_STATUSES } from '../entities/CvVersion.ts'
import type { ConsultantSummary, CvInput, StoredCv } from '../repositories/cv.repository.ts'
import type { VersionListItem, VersionName } from '../repositories/version.repository.ts'
import type { CvMissionInput } from '../services/cv-missions.ts'
import type { VersionDraft, VersionUpdate } from '../services/cv.service.ts'
import type { DiffSection } from '../services/version-diff.ts'
import type { TakenGaps } from '../services/version-resync.ts'
import { validationError } from '../utils/api-error.ts'
import {
  parseDate as optionalDate,
  parseEnum,
  parseInteger,
  parseList,
  parseMarkdown as markdown,
  parseName as name,
  parseObject as object,
  parseText,
  parseUuid,
  rejectUnknownKeys,
} from '../utils/validation.ts'
import { toResponse } from './http.mapper.ts'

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

/** Terms of a previous experience that was part of studies, left out when there are none. */
const contractOf = (
  value: unknown,
  kind: ExperienceKind,
  path: string,
): { contract?: ExperienceContract } => {
  if (value === null || value === undefined) return {}
  if (kind !== 'previous') throw validationError(`${path} ne concerne qu’une expérience antérieure`)
  return { contract: parseEnum(value, path, EXPERIENCE_CONTRACTS) }
}

/** Employer or client of an experience; a mission may not name its client, which cannot always be cited. */
const companyOf = (value: unknown, kind: ExperienceKind, path: string): string =>
  kind === 'mission' ? (optionalName(value, path) ?? '') : name(value, path)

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
      const kind = experienceKind(experience.kind, `experiences[${i}].kind`)
      return {
        kind,
        ...contractOf(experience.contract, kind, `experiences[${i}].contract`),
        company: companyOf(experience.company, kind, `experiences[${i}].company`),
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

/** Longest values of a mission the consultant adds, as the database checks them. */
export const CV_MISSION_LIMITS = { project: 200, teamContext: 500 }

/** Mission behind an experience sent for a master CV; an experience without one was typed by the consultant. */
const parseCvMission = (value: unknown, company: string, path: string): CvMissionInput => {
  const mission = object(value ?? {}, `${path}.mission`)
  const linked = mission.linked === true
  const clientId = mission.client_id ? parseUuid(mission.client_id, `${path}.client_id`) : null
  if (!linked && !clientId && !company) throw validationError(`${path}.company est obligatoire`)
  return {
    id: mission.id ? parseUuid(mission.id, `${path}.mission.id`) : null,
    linked,
    clientId,
    projectName: parseText(
      mission.project_name ?? null,
      `${path}.project_name`,
      CV_MISSION_LIMITS.project,
    ),
    teamContext: parseText(
      mission.team_context ?? null,
      `${path}.team_context`,
      CV_MISSION_LIMITS.teamContext,
    ),
    keptApartFrom: list(mission.kept_apart_from ?? [], `${path}.kept_apart_from`).map((id) =>
      parseUuid(id, `${path}.kept_apart_from`),
    ),
  }
}

/** Master CV sent to be saved: its content, and the mission behind each experience. */
export const parseMasterCv = (value: unknown): CvInput => {
  const content = parseCvContent(value)
  const sent = object(value, 'content').experiences as { mission?: unknown }[] | undefined
  return {
    content,
    missions: content.experiences.map(({ kind, company }, i) =>
      kind === 'mission' ? parseCvMission(sent?.[i]?.mission, company, `experiences[${i}]`) : null,
    ),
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
  skills: content.skills.map(
    ({ referentialIds: _referentialIds, categoryId: _categoryId, ...skill }) => skill,
  ),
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
    ...(e.contract ? { contract: e.contract } : {}),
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

/** Longest city name accepted, as the database checks it. */
const MAX_CITY = 100

/** City of a consultant as typed, `null` to clear it. */
export const getCity = (req: Request): string | null => {
  const body = object(req.body ?? {}, 'body')
  rejectUnknownKeys(body, ['city'])
  return parseText(body.city, 'city', MAX_CITY)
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

/** JSON of a version layout, in the API snake_case. */
export const toCvLayoutResponse = (layout: CvLayout) => ({
  order: layout.order,
  hidden: layout.hidden,
  featured_categories: layout.featuredCategories,
  anonymized: layout.anonymized,
})

/** JSON of the content of a master CV, each experience with its mission when the reader may see it. */
const toMasterContentResponse = ({ content, missions }: StoredCv) => {
  const response = toCvContentResponse(content)
  return {
    ...response,
    experiences: response.experiences.map((experience, i) => {
      const mission = missions[i]
      return mission ? { ...experience, mission: toResponse(mission) } : experience
    }),
  }
}

/** Master CV as JSON, with the dates of its last change and of its last confirmation, its missions to come, and whether its consultant is still active. */
export const toMasterCvResponse = (cv: StoredCv) => ({
  content: toMasterContentResponse(cv),
  upcoming_missions: cv.upcoming.map(toResponse),
  updated_at: cv.updatedAt,
  confirmed_at: cv.confirmedAt,
  consultant_active: cv.consultantActive,
  city: cv.city,
})

/** JSON of the client of a version, by its name only. */
const toClientRef = (client: VersionListItem['client'] | undefined) =>
  client ? { id: client.id, name: client.name } : null

/** JSON of a version as listed: without its content and layout. */
export const toVersionSummaryResponse = (version: VersionListItem, outdated?: boolean) => ({
  id: version.id,
  consultant_id: version.consultantId,
  client: toClientRef(version.client),
  name: version.name,
  status: version.status,
  source_updated_at: version.sourceUpdatedAt,
  // Only given where it was computed: the master CV changed something the version has yet to take or refuse.
  outdated,
  created_at: version.createdAt,
  updated_at: version.updatedAt,
})

/** JSON of a version listed outside its consultant, with their name and, where computed, the number of its differences. */
export const toOwnedVersionResponse = (version: VersionName & { gaps?: number }) => ({
  id: version.id,
  name: version.name,
  status: version.status,
  updated_at: version.updatedAt,
  client: toClientRef(version.client),
  consultant: {
    id: version.consultant.id,
    first_name: version.consultant.firstName,
    last_name: version.consultant.lastName,
  },
  gaps: version.gaps,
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
  years_of_experience: consultant.yearsOfExperience,
  cv_updated_at: consultant.cvUpdatedAt,
  cv_confirmed_at: consultant.cvConfirmedAt,
  city: consultant.city,
  active: consultant.active,
  skills: consultant.skills,
})
