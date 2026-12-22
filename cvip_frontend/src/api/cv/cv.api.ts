/** CV calls: master CV, commercial versions, previews and client shares. */
import { BASE_URL, request, requestBlob, requestText } from '../core/http-client'

/** CEFR language levels, from beginner to mastery. */
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

/** CEFR language level. */
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/** Identifier of a CV section. */
export type CvSectionId =
  | 'summary'
  | 'experience'
  | 'skills'
  | 'aiExpertise'
  | 'languages'
  | 'education'
  | 'certifications'
  | 'sectors'
  | 'interests'

/** Labels of the CV sections. */
export const SECTION_LABELS: Record<CvSectionId, string> = {
  summary: 'Profil',
  experience: 'Expériences',
  skills: 'Compétences',
  aiExpertise: 'Expertise IA',
  languages: 'Langues',
  education: 'Formation',
  certifications: 'Certifications',
  sectors: 'Secteurs d’activité',
  interests: 'Centres d’intérêt',
}

/** Skill of a CV (level 1 to 5); its category comes from the skills referential. */
export interface CvSkill {
  name: string
  category?: string | null
  level: number | null
  years: number | null
  hidden?: boolean
  /** Marked by the consultant on the master CV: opens the skills, after those a version puts forward. */
  key?: boolean
  /** Put forward by a version: named under the title and listed first. */
  featured?: boolean
}

/** Kind of an experience: a mission for XPEHO, or a position held before. */
export type ExperienceKind = 'mission' | 'previous'

/** Labels of the experience kinds. */
export const EXPERIENCE_KIND_LABELS: Record<ExperienceKind, string> = {
  mission: 'Mission XPEHO',
  previous: 'Expérience antérieure',
}

/** Professional experience (dates `YYYY-MM-DD`). */
export interface CvExperience {
  kind: ExperienceKind
  company: string
  title: string
  start_date: string
  end_date: string | null
  description: string
  skills: string[]
  hidden?: boolean
}

/** Content of a CV, as exchanged with the API. */
export interface CvContent {
  first_name: string
  last_name: string
  job_title: string
  years_of_experience: number | null
  summary: string
  /** Professional use of AI, in limited Markdown. */
  ai_expertise: string
  skills: CvSkill[]
  languages: { code: string; level: CefrLevel }[]
  education: { degree: string; school: string | null; year: number | null }[]
  certifications: {
    title: string
    organization: string | null
    obtained_on: string | null
    expires_on: string | null
  }[]
  experiences: CvExperience[]
  sectors: string[]
  interests: string
}

/** Layout of a version. */
export interface CvLayout {
  order: CvSectionId[]
  hidden: CvSectionId[]
  /** Skill categories shown as tiles, at most `MAX_FEATURED_CATEGORIES`. */
  featured_categories: string[]
  anonymized: boolean
}

/** Status of a version. */
export type VersionStatus = 'draft' | 'ready' | 'sent' | 'archived'

/** Labels of the version statuses. */
export const STATUS_LABELS: Record<VersionStatus, string> = {
  draft: 'Brouillon',
  ready: 'Prête',
  sent: 'Envoyée',
  archived: 'Archivée',
}

/** Commercial version as listed, without its content. */
export interface VersionSummary {
  id: string
  consultant_id: string
  name: string
  status: VersionStatus
  outdated?: boolean
  updated_at: string
}

/** Commercial version of a CV. */
export interface CvVersion extends VersionSummary {
  /** Only given when a version is read: `false` once its consultant was deactivated, no write is accepted then. */
  consultant_active?: boolean
  content: CvContent
  layout: CvLayout
}

/** Consultant as listed for the commercial team. */
export interface ConsultantSummary {
  id: string
  first_name: string
  last_name: string
  job_title: string | null
  cv_updated_at: string
  cv_confirmed_at: string | null
  /** Names of the skills of the master CV, in the order of the CV. */
  skills: string[]
}

/** Recipient of a share, with its views. */
export interface ShareRecipient {
  id: string
  name: string
  email: string
  revoked_at: string | null
  views: number
  downloads: number
  last_viewed_at: string | null
}

/** Share of a version. */
export interface Share {
  id: string
  expires_at: string
  allow_download: boolean
  revoked_at: string | null
  created_at: string
  recipients: ShareRecipient[]
}

/** Personal link just created: path and password shown once. */
export interface IssuedLink {
  id: string
  name: string
  email: string
  path: string
  password: string
}

/** Master CV of a consultant, with the dates of its last change and of its last confirmation. */
export interface MasterCv {
  content: CvContent
  updated_at: string
  confirmed_at: string | null
  /** `false` once the consultant was deactivated: their versions no longer accept any write. */
  consultant_active?: boolean
}

/** Consultants, filtered by name or skill. */
export const listConsultants = (q = ''): Promise<ConsultantSummary[]> =>
  request(q ? `/consultants?q=${encodeURIComponent(q)}` : '/consultants')

/** Master CV of a consultant. */
export const getMasterCv = (consultantId: string): Promise<MasterCv> =>
  request(`/consultants/${consultantId}/cv`)

/** Saves the whole master CV. */
export const saveMasterCv = (consultantId: string, content: CvContent): Promise<MasterCv> =>
  request(`/consultants/${consultantId}/cv`, { method: 'PUT', body: JSON.stringify({ content }) })

/** Declares still accurate the master CV last changed at `updatedAt`; refused if it was changed since. */
export const confirmMasterCv = (
  consultantId: string,
  updatedAt: string,
): Promise<{ confirmed_at: string }> =>
  request(`/consultants/${consultantId}/cv/confirm`, {
    method: 'POST',
    body: JSON.stringify({ updated_at: updatedAt }),
  })

/** HTML rendering of the master CV. */
export const previewMasterCv = (consultantId: string): Promise<string> =>
  requestText(`/consultants/${consultantId}/cv/preview`)

/** HTML rendering of the master CV as it would be once `content` is saved; saves nothing. */
export const previewMasterCvDraft = (consultantId: string, content: CvContent): Promise<string> =>
  requestText(`/consultants/${consultantId}/cv/preview`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  })

/** Versions of a consultant's CV, without their content. */
export const listVersions = (consultantId: string): Promise<VersionSummary[]> =>
  request(`/consultants/${consultantId}/versions`)

/** Creates a version from the master CV. */
export const createVersion = (consultantId: string, name: string): Promise<CvVersion> =>
  request(`/consultants/${consultantId}/versions`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })

/** One version. */
export const getVersion = (id: string): Promise<CvVersion> => request(`/versions/${id}`)

/** Updates a version (name, status, content, layout). */
export const updateVersion = (
  id: string,
  values: Partial<Pick<CvVersion, 'name' | 'status' | 'content' | 'layout'>>,
): Promise<CvVersion> =>
  request(`/versions/${id}`, { method: 'PATCH', body: JSON.stringify(values) })

/** Duplicates a version. */
export const duplicateVersion = (id: string): Promise<CvVersion> =>
  request(`/versions/${id}/duplicate`, { method: 'POST' })

/** Version brought up to date with the master CV, and the categories it no longer puts forward. */
export interface ResyncedVersion extends CvVersion {
  removed_featured_categories: string[]
}

/** Whether the master CV has an item the version lacks, has it differently, or no longer has it. */
export type DiffKind = 'added' | 'modified' | 'removed'

/** Section a difference falls in. */
export type DiffSectionId =
  | 'identity'
  | 'jobTitle'
  | 'summary'
  | 'aiExpertise'
  | 'skills'
  | 'languages'
  | 'education'
  | 'certifications'
  | 'experiences'
  | 'sectors'
  | 'interests'

/** Field of an item or of a single-valued section that a difference concerns (mirror of the backend's `DiffField`). */
export type DiffField =
  | 'firstName'
  | 'lastName'
  | 'yearsOfExperience'
  | 'photoUrl'
  | 'jobTitle'
  | 'summary'
  | 'aiExpertise'
  | 'interests'
  | 'category'
  | 'level'
  | 'years'
  | 'key'
  | 'school'
  | 'year'
  | 'organization'
  | 'obtainedOn'
  | 'expiresOn'
  | 'title'
  | 'endDate'
  | 'description'
  | 'skills'

/** One field that differs: the value of the version, then the value of the master CV. */
export interface DiffChange {
  field: DiffField
  before: string | null
  after: string | null
}

/** One filled field of an added or removed item. */
export interface DiffDetail {
  field: DiffField
  value: string
}

/** One item that differs, named unless it is the single value of its section: `changes` when it is modified, `details` when it is added or removed. */
export interface DiffEntry {
  kind: DiffKind
  name?: string
  changes?: DiffChange[]
  details?: DiffDetail[]
}

/** Differences of one section. */
export interface DiffSection {
  section: DiffSectionId
  entries: DiffEntry[]
}

/** Differences between a version and the master CV, the master CV being the source. */
export const getVersionDiff = (id: string): Promise<DiffSection[]> =>
  request<{ sections: DiffSection[] }>(`/versions/${id}/diff`).then(({ sections }) => sections)

/** Resynchronizes a version with the master CV; `include_texts` also takes back its title, summary and AI expertise. */
export const resyncVersion = (
  id: string,
  options: { include_texts: boolean },
): Promise<ResyncedVersion> =>
  request(`/versions/${id}/resync`, { method: 'POST', body: JSON.stringify(options) })

/** HTML rendering of a version. */
export const previewVersion = (id: string): Promise<string> =>
  requestText(`/versions/${id}/preview`)

/** HTML rendering of a version as it would be once `draft` is saved; saves nothing. */
export const previewVersionDraft = (
  id: string,
  draft: Pick<CvVersion, 'content' | 'layout'>,
): Promise<string> =>
  requestText(`/versions/${id}/preview`, { method: 'POST', body: JSON.stringify(draft) })

/** PDF of a version. */
export const versionPdf = (id: string): Promise<Blob> => requestBlob(`/versions/${id}/pdf`)

/** Shares of a version. */
export const listShares = (versionId: string): Promise<Share[]> =>
  request(`/versions/${versionId}/shares`)

/** Values of a new share. */
export interface NewShare {
  recipients: { name: string; email: string }[]
  expires_in_days: number
  allow_download: boolean
}

/** Shares a version with named recipients. */
export const createShare = (
  versionId: string,
  values: NewShare,
): Promise<{ expires_at: string; recipients: IssuedLink[] }> =>
  request(`/versions/${versionId}/shares`, { method: 'POST', body: JSON.stringify(values) })

/** Revokes a whole share. */
export const revokeShare = (id: string): Promise<void> =>
  request(`/shares/${id}/revoke`, { method: 'POST' })

/** Revokes the link of one recipient. */
export const revokeRecipient = (id: string): Promise<void> =>
  request(`/share-recipients/${id}/revoke`, { method: 'POST' })

/** Public address of a personal link (served by the API, outside the internal interface). */
export const publicLinkUrl = (path: string): string =>
  `${globalThis.location.origin}${BASE_URL}${path}`
