/** CV calls: master CV, commercial versions and previews. */
import { request, requestBlob, requestFile, requestText } from '../core/http-client'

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

/** Skill of a CV (level 1 to 5); its category comes from the skills referential. */
export interface CvSkill {
  name: string
  category?: string | null
  level: number | null
  years: number | null
  hidden?: boolean
}

/** Kind of an experience: a mission for XPEHO, or a position held before. */
export type ExperienceKind = 'mission' | 'previous'

/** Terms of a previous experience that was part of studies, in the order of the choice list. */
export const CONTRACT_LABELS = { apprenticeship: 'Alternance', internship: 'Stage' } as const

/** Terms of a previous experience that was part of studies. */
export type ExperienceContract = keyof typeof CONTRACT_LABELS

/** Mission for XPEHO behind an experience of the master CV, given to who may change that CV. */
export interface CvMission {
  /** `null` until the mission added by the consultant is saved. */
  id: string | null
  /** Whether a commercial entered it: its job title, client and dates then come from its sheet. */
  linked: boolean
  /** `null` when the consultant wrote the name of the client. */
  client_id: string | null
  /** Real name of the client, which the CV does not always show. */
  client_name: string
  project_name: string | null
  team_context: string | null
  /** Who to ask for a correction of a linked mission. */
  owner_name: string | null
  /** Linked missions the consultant declared different from this one. */
  kept_apart_from: string[]
  /** Linked mission that seems to be the same one. */
  twin_id: string | null
}

/** Mission entered by a commercial that has not started yet: on the CV from its first day. */
export interface UpcomingMission {
  client_name: string
  project_name: string
  role: string
  start_on: string
}

/** Professional experience (dates `YYYY-MM-DD`). */
export interface CvExperience {
  kind: ExperienceKind
  /** Only on a previous experience that was part of studies. */
  contract?: ExperienceContract
  /** Empty for a mission whose client the CV must not mention. */
  company: string
  title: string
  start_date: string
  end_date: string | null
  description: string
  skills: string[]
  hidden?: boolean
  /** Only on a mission of the master CV. */
  mission?: CvMission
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
  /** Client the version is prepared for, `null` for none. */
  client: { id: string; name: string } | null
  name: string
  status: VersionStatus
  outdated?: boolean
  updated_at: string
}

/** Version listed outside its consultant, with their name. */
export interface OwnedVersion extends Pick<
  VersionSummary,
  'id' | 'client' | 'name' | 'status' | 'updated_at'
> {
  consultant: { id: string; first_name: string; last_name: string }
  /** Differences with the master CV still to take or keep; none for a version already sent. */
  gaps: number
}

/** Versions not archived of every consultant, the latest changed first. */
export const listCurrentVersions = (): Promise<OwnedVersion[]> => request('/versions')

/** The same versions without their differences, which the server then has no master CV to read for. */
export const listVersionNames = (): Promise<Omit<OwnedVersion, 'gaps'>[]> =>
  request('/versions?gaps=false')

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
  years_of_experience: number | null
  cv_updated_at: string
  cv_confirmed_at: string | null
  /** Names of the skills of the master CV, in the order of the CV. */
  skills: string[]
  city?: string | null
}

/** Master CV of a consultant, with the dates of its last change and of its last confirmation. */
export interface MasterCv {
  content: CvContent
  upcoming_missions?: UpcomingMission[]
  updated_at: string
  confirmed_at: string | null
  /** `false` once the consultant was deactivated: their versions no longer accept any write. */
  consultant_active?: boolean
  /** City of the consultant, apart from the CV. */
  city?: string | null
}

/** Cities already typed by consultants, in order. */
export const listCities = (): Promise<string[]> => request('/consultants/cities')

/** Writes the city of a consultant, cleared when empty. */
export const saveCity = (consultantId: string, city: string): Promise<{ city: string | null }> =>
  request(`/consultants/${consultantId}/city`, { method: 'PUT', body: JSON.stringify({ city }) })

/** Every active consultant, by name. */
export const listConsultants = (): Promise<ConsultantSummary[]> => request('/consultants')

/** Master CV of a consultant. */
export const getMasterCv = (consultantId: string): Promise<MasterCv> =>
  request(`/consultants/${consultantId}/cv`)

/** Saves the whole master CV as typed on the one last changed at `updatedAt`; refused if it was changed since. */
export const saveMasterCv = (
  consultantId: string,
  content: CvContent,
  updatedAt: string,
): Promise<MasterCv> =>
  request(`/consultants/${consultantId}/cv`, {
    method: 'PUT',
    body: JSON.stringify({ content, updated_at: updatedAt }),
  })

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

/** Versions of a consultant's CV, without their content. */
export const listVersions = (consultantId: string): Promise<VersionSummary[]> =>
  request(`/consultants/${consultantId}/versions`)

/** Creates a version from the master CV, for a client or none. */
export const createVersion = (
  consultantId: string,
  values: { name: string; client_id?: string | null },
): Promise<CvVersion> =>
  request(`/consultants/${consultantId}/versions`, {
    method: 'POST',
    body: JSON.stringify(values),
  })

/** One version. */
export const getVersion = (id: string): Promise<CvVersion> => request(`/versions/${id}`)

/** Changes of a version; `settled_gaps` names the differences taken or kept, which then no longer count. */
export type VersionChanges = Partial<
  Pick<CvVersion, 'name' | 'status' | 'content' | 'layout'> & {
    client_id: string | null
    settled_gaps: string[]
  }
>

/** Updates a version. */
export const updateVersion = (id: string, values: VersionChanges): Promise<CvVersion> =>
  request(`/versions/${id}`, { method: 'PATCH', body: JSON.stringify(values) })

/** Duplicates a version; the copy keeps the client and takes a name of its own unless they are given. */
export const duplicateVersion = (
  id: string,
  values: { name?: string; client_id?: string | null } = {},
): Promise<CvVersion> =>
  request(`/versions/${id}/duplicate`, { method: 'POST', body: JSON.stringify(values) })

/** Deletes an archived version for good, with its shares and their views. */
export const deleteVersion = (id: string): Promise<void> =>
  request(`/versions/${id}`, { method: 'DELETE' })

/** Content and layout of a version once differences are taken, and the categories it no longer puts forward. */
export interface ResyncedDraft extends Pick<CvVersion, 'content' | 'layout'> {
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
  | 'name'
  | 'degree'
  | 'company'
  | 'category'
  | 'level'
  | 'years'
  | 'school'
  | 'year'
  | 'organization'
  | 'obtainedOn'
  | 'expiresOn'
  | 'title'
  | 'startDate'
  | 'endDate'
  | 'contract'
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
  /** Names what the master CV changed: a further change there gives another one. */
  id: string
  kind: DiffKind
  name?: string
  /** First day of an experience (`YYYY-MM-DD`). */
  start_date?: string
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

/** Takes differences of the master CV into a version, or into the changes being typed when given; saves nothing. */
export const resyncVersion = (
  id: string,
  values: { take: string[] } & Partial<Pick<CvVersion, 'content' | 'layout'>>,
): Promise<ResyncedDraft> =>
  request(`/versions/${id}/resync`, { method: 'POST', body: JSON.stringify(values) })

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

/** PDF of the master CV, with its file name. */
export const masterCvPdf = (consultantId: string): Promise<{ blob: Blob; name: string | null }> =>
  requestFile(`/consultants/${consultantId}/cv/pdf`)
