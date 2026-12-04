/** CV document exchanged with the backend: the master CV content plus the layout choices of a commercial version. */

/**
 * Format of a stored CvDocument (content and layout of a version): bump it on any change that older stored
 * documents do not satisfy, with a migration that upgrades the stored versions of the previous format.
 */
export const CV_DOCUMENT_FORMAT = 1

/** CEFR language levels, from beginner to mastery. */
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

/** Most skills a version puts forward: they are named in the line under the title of the CV. */
export const MAX_FEATURED_SKILLS = 5

/** CEFR language level. */
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/** Sections a CV can show, in the order the layout lists them. */
export const CV_SECTION_IDS = [
  'summary',
  'experience',
  'skills',
  'languages',
  'education',
  'certifications',
  'sectors',
  'interests',
] as const

/** Identifier of a CV section. */
export type CvSectionId = (typeof CV_SECTION_IDS)[number]

/** Skill shown on the CV; `level` is on a 1 to 5 scale. */
export interface CvSkill {
  name: string
  level: number | null
  years: number | null
  hidden?: boolean
  /** Put forward by a version: named under the title and listed first. */
  featured?: boolean
}

/** Spoken language (ISO 639-1 code) and its CEFR level. */
export interface CvLanguage {
  code: string
  level: CefrLevel
}

/** Initial education entry. */
export interface CvEducation {
  degree: string
  school: string | null
  year: number | null
}

/** Certification or continuing training, dates as `YYYY-MM-DD`. */
export interface CvCertification {
  title: string
  organization: string | null
  obtainedOn: string | null
  expiresOn: string | null
}

/** Professional experience; dates as `YYYY-MM-DD`, description in limited Markdown. */
export interface CvExperience {
  company: string
  title: string
  startDate: string
  endDate: string | null
  description: string
  skills: string[]
  hidden?: boolean
}

/** Content of a CV, as stored by CViP (texts in limited Markdown). */
export interface CvContent {
  firstName: string
  lastName: string
  jobTitle: string
  yearsOfExperience: number | null
  photoUrl: string | null
  summary: string
  skills: CvSkill[]
  languages: CvLanguage[]
  education: CvEducation[]
  certifications: CvCertification[]
  experiences: CvExperience[]
  sectors: string[]
  interests: string
}

/** Layout of a version: section order, hidden sections and anonymization. */
export interface CvLayout {
  order: CvSectionId[]
  hidden: CvSectionId[]
  anonymized: boolean
}

/** Default layout: every section shown in the canonical order, name and photo visible. */
export const DEFAULT_LAYOUT: CvLayout = {
  order: [...CV_SECTION_IDS],
  hidden: [],
  anonymized: false,
}

/** A CV ready to render: its content and the layout to apply. */
export interface CvDocument {
  content: CvContent
  layout: CvLayout
}
