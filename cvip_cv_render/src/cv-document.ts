/** CV document exchanged with the backend: the master CV content plus the layout choices of a commercial version. */

/**
 * Format of a stored CvDocument (content and layout of a version): bump it on any change that older stored
 * documents do not satisfy, with a migration that upgrades the stored versions of the previous format.
 */
export const CV_DOCUMENT_FORMAT = 3

/** CEFR language levels, from beginner to mastery. */
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

/** Most skill categories a version puts forward: each one becomes a tile under the summary. */
export const MAX_FEATURED_CATEGORIES = 3

/** Skills named on the tile of a category: its first ones. */
export const TILE_SKILLS = 3

/** Highest skill level of a CV (levels go from 1 to it). */
export const MAX_SKILL_LEVEL = 5

/** CEFR language level. */
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/** Sections a CV can show, in their default order. */
export const CV_SECTION_IDS = [
  'summary',
  'skills',
  'aiExpertise',
  'experience',
  'education',
  'certifications',
  'languages',
  'sectors',
  'interests',
] as const

/** Identifier of a CV section. */
export type CvSectionId = (typeof CV_SECTION_IDS)[number]

/** Skill shown on the CV; `level` is on a 1 to 5 scale, `category` comes from the skills referential. */
export interface CvSkill {
  name: string
  category: string | null
  level: number | null
  years: number | null
  hidden?: boolean
  /** Identifiers of the skill in the referential, those merged into it included: they outlive its name. Never sent to a client. */
  referentialIds?: string[]
  /** Identifier of its category, which outlives the name of the category. Never sent to a client. */
  categoryId?: string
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

/** Kinds of experience: a mission done for XPEHO, or a position held before. */
export const EXPERIENCE_KINDS = ['mission', 'previous'] as const

/** Kind of an experience. */
export type ExperienceKind = (typeof EXPERIENCE_KINDS)[number]

/** Terms under which a previous experience was part of studies. */
export const EXPERIENCE_CONTRACTS = ['apprenticeship', 'internship'] as const

/** Terms of a previous experience that was part of studies. */
export type ExperienceContract = (typeof EXPERIENCE_CONTRACTS)[number]

/** Professional experience; dates as `YYYY-MM-DD`, description in limited Markdown. */
export interface CvExperience {
  kind: ExperienceKind
  /** Only on a previous experience that was part of studies. */
  contract?: ExperienceContract
  /** Empty for a mission whose client must not be mentioned. */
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
  /** Professional use of AI, in limited Markdown. */
  aiExpertise: string
  skills: CvSkill[]
  languages: CvLanguage[]
  education: CvEducation[]
  certifications: CvCertification[]
  experiences: CvExperience[]
  sectors: string[]
  interests: string
}

/** Layout of a version: section order, hidden sections, skill categories put forward and anonymization. */
export interface CvLayout {
  order: CvSectionId[]
  hidden: CvSectionId[]
  /** Skill categories shown as tiles, at most `MAX_FEATURED_CATEGORIES`. */
  featuredCategories: string[]
  anonymized: boolean
}

/** Default layout: every section shown in the default order, no tile chosen, name and photo visible. */
export const DEFAULT_LAYOUT: CvLayout = {
  order: [...CV_SECTION_IDS],
  hidden: [],
  featuredCategories: [],
  anonymized: false,
}

/** XPEHO business engineer shown on a CV sent to a client: the commercial who sends it. Not stored with the CV. */
export interface CvContact {
  name: string | null
  email: string
  phone: string | null
}

/** A CV ready to render: its content and the layout to apply. */
export interface CvDocument {
  content: CvContent
  layout: CvLayout
}
