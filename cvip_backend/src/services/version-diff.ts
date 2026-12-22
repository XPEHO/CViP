/** Differences between the master CV and a commercial version, section by section, the master CV being the source. */
import type { CvContent } from 'cvip_cv_render/document'
import { experienceKey, nameKey } from './version-resync.ts'

/** Natures of a difference: the master CV has an item the version lacks, has it differently, or no longer has it. */
export const DIFF_KINDS = ['added', 'modified', 'removed'] as const

/** Nature of a difference. */
export type DiffKind = (typeof DIFF_KINDS)[number]

/** Sections a difference can fall in, in display order. */
export const DIFF_SECTION_IDS = [
  'identity',
  'jobTitle',
  'summary',
  'aiExpertise',
  'skills',
  'languages',
  'education',
  'certifications',
  'experiences',
  'sectors',
  'interests',
] as const

/** Section a difference falls in. */
export type DiffSectionId = (typeof DIFF_SECTION_IDS)[number]

/** Fields of an item or of a single-valued section that a difference can concern. */
export const DIFF_FIELDS = [
  'firstName',
  'lastName',
  'yearsOfExperience',
  'photoUrl',
  'jobTitle',
  'summary',
  'aiExpertise',
  'interests',
  'category',
  'level',
  'years',
  'key',
  'school',
  'year',
  'organization',
  'obtainedOn',
  'expiresOn',
  'title',
  'endDate',
  'description',
  'skills',
] as const

/** Field a difference concerns. */
export type DiffField = (typeof DIFF_FIELDS)[number]

/** One field that differs: the value held by the version and the one held by the master CV. */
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

/** One item that differs, named unless it is the single value of its section; `changes` is given for a modified item, `details` for an added or removed one that has any. */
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

/** Field values of an item, as text. */
type Fields = Partial<Record<DiffField, string | null>>

/** Text of a value, `null` when it is empty. */
const text = (value: string | number | null | undefined): string | null =>
  value === null || value === undefined || value === '' ? null : String(value)

/** Fields that differ between the version and the master CV. */
const changesBetween = (version: Fields, master: Fields): DiffChange[] =>
  (Object.keys(master) as DiffField[]).flatMap((field) =>
    version[field] === master[field]
      ? []
      : [{ field, before: version[field] ?? null, after: master[field] ?? null }],
  )

/** Filled fields of an item, none given when it has none. */
const detailsOf = (fields: Fields): Pick<DiffEntry, 'details'> => {
  const details = (Object.entries(fields) as [DiffField, string | null][]).flatMap(
    ([field, value]) => (value ? [{ field, value }] : []),
  )
  return details.length > 0 ? { details } : {}
}

/** An item of a list: how it is matched, shown and compared. */
interface Item {
  key: string
  name: string
  fields: Fields
}

/**
 * Entries of a list: added and modified items in the order of the master CV, then those it no longer has.
 * Two items of the same key are matched in order.
 */
const diffList = (master: Item[], version: Item[]): DiffEntry[] => {
  const unmatched = new Map<string, Item[]>()
  for (const item of version) unmatched.set(item.key, [...(unmatched.get(item.key) ?? []), item])
  const entries: DiffEntry[] = []
  for (const item of master) {
    const previous = unmatched.get(item.key)?.shift()
    if (!previous) {
      entries.push({ kind: 'added', name: item.name, ...detailsOf(item.fields) })
      continue
    }
    const changes = changesBetween(previous.fields, item.fields)
    if (changes.length > 0) entries.push({ kind: 'modified', name: item.name, changes })
  }
  for (const rest of unmatched.values())
    for (const item of rest)
      entries.push({ kind: 'removed', name: item.name, ...detailsOf(item.fields) })
  return entries
}

/** A single value of the CV, as one modified entry when it differs. */
const diffFields = (master: Fields, version: Fields): DiffEntry[] => {
  const changes = changesBetween(version, master)
  return changes.length > 0 ? [{ kind: 'modified', changes }] : []
}

/** Skill as a list item. */
const skillItem = (skill: CvContent['skills'][number]): Item => ({
  key: nameKey(skill.name),
  name: skill.name,
  fields: {
    category: text(skill.category),
    level: text(skill.level),
    years: text(skill.years),
    key: skill.key ? 'Oui' : null,
  },
})

/** Language as a list item. */
const languageItem = (language: CvContent['languages'][number]): Item => ({
  key: language.code,
  name: language.code,
  fields: { level: language.level },
})

/** Education entry as a list item. */
const educationItem = (education: CvContent['education'][number]): Item => ({
  key: nameKey(education.degree),
  name: education.degree,
  fields: { school: text(education.school), year: text(education.year) },
})

/** Certification as a list item. */
const certificationItem = (certification: CvContent['certifications'][number]): Item => ({
  key: nameKey(certification.title),
  name: certification.title,
  fields: {
    organization: text(certification.organization),
    obtainedOn: text(certification.obtainedOn),
    expiresOn: text(certification.expiresOn),
  },
})

/** An experience as a list item: kind, company and start date identify it, as for a resynchronization. */
const experienceItem = (experience: CvContent['experiences'][number]): Item => ({
  key: experienceKey(experience),
  name: `${experience.company} (${experience.startDate})`,
  fields: {
    title: text(experience.title),
    endDate: text(experience.endDate),
    description: text(experience.description),
    skills: text(experience.skills.join(', ')),
  },
})

/** Sector as a list item. */
const sectorItem = (name: string): Item => ({ key: nameKey(name), name, fields: {} })

/** Values of the single-valued sections of a CV. */
const scalarSections = (content: CvContent): Partial<Record<DiffSectionId, Fields>> => ({
  identity: {
    firstName: text(content.firstName),
    lastName: text(content.lastName),
    yearsOfExperience: text(content.yearsOfExperience),
    photoUrl: text(content.photoUrl),
  },
  jobTitle: { jobTitle: text(content.jobTitle) },
  summary: { summary: text(content.summary) },
  aiExpertise: { aiExpertise: text(content.aiExpertise) },
  interests: { interests: text(content.interests) },
})

/** What the version has to take from the master CV to match it; empty when it already matches. */
export const diffVersion = (master: CvContent, version: CvContent): DiffSection[] => {
  const masterValues = scalarSections(master)
  const versionValues = scalarSections(version)
  /** Differences of a single-valued section. */
  const single = (section: DiffSectionId): DiffSection => ({
    section,
    entries: diffFields(masterValues[section] ?? {}, versionValues[section] ?? {}),
  })
  /** Differences of a list section, its items read from the CV by `from`. */
  const list = <T>(
    section: DiffSectionId,
    toItem: (value: T) => Item,
    from: (c: CvContent) => T[],
  ) => ({
    section,
    entries: diffList(from(master).map(toItem), from(version).map(toItem)),
  })
  const sections: DiffSection[] = [
    single('identity'),
    single('jobTitle'),
    single('summary'),
    single('aiExpertise'),
    list('skills', skillItem, (c) => c.skills),
    list('languages', languageItem, (c) => c.languages),
    list('education', educationItem, (c) => c.education),
    list('certifications', certificationItem, (c) => c.certifications),
    list('experiences', experienceItem, (c) => c.experiences),
    list('sectors', sectorItem, (c) => c.sectors),
    single('interests'),
  ]
  return sections.filter((section) => section.entries.length > 0)
}
