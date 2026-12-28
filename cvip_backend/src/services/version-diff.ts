/** Differences between the master CV and a commercial version: what changed in the master CV since the version was last compared to it. */
import { createHash } from 'node:crypto'
import type { CvContent, CvExperience, CvSkill } from 'cvip_cv_render/document'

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
  'name',
  'degree',
  'company',
  'category',
  'level',
  'years',
  'school',
  'year',
  'organization',
  'obtainedOn',
  'expiresOn',
  'title',
  'startDate',
  'endDate',
  'contract',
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
  /** Stands for what the master CV changed: a later change of the same item gives another identifier. */
  id: string
  kind: DiffKind
  name?: string
  /** First day of an experience: with its name, what tells it apart from the others. */
  startDate?: string
  changes?: DiffChange[]
  details?: DiffDetail[]
}

/** Differences of one section. */
export interface DiffSection {
  section: DiffSectionId
  entries: DiffEntry[]
}

/** Matching key of a name or company: case and surrounding spaces ignored. */
export const nameKey = (text: string) => text.trim().toLowerCase()

/** What names an experience: its company, or its job title when the client must not be mentioned. */
export const experienceLabel = ({ company, title }: Pick<CvExperience, 'company' | 'title'>) =>
  company || title

/** Matching key of an experience: the master CV gives no identifier, so kind, name and start date stand for one. */
export const experienceKey = (experience: CvExperience) =>
  `${experience.kind}|${nameKey(experienceLabel(experience))}|${experience.startDate}`

/** Item of a list section, or the whole content for a single-valued section, read by field. */
export type FieldValues = Partial<Record<DiffField, unknown>>

/** Item of a list section with its key, unique in its list. */
export interface KeyedItem {
  key: string
  values: FieldValues
}

/** How a list section is read, matched, named, compared and written back. */
export interface ListSection {
  read: (content: CvContent) => KeyedItem[]
  write: (content: CvContent, items: KeyedItem[]) => CvContent
  nameOf: (values: FieldValues) => string
  /** Field that names the item: compared, but not repeated among its details. */
  naming: DiffField | null
  fields: DiffField[]
}

/** Lists of the CV content whose items are objects. */
type ListProperty = 'skills' | 'languages' | 'education' | 'certifications' | 'experiences'

/** Items with their keys made unique: two items of the same key are matched in order. */
const keyed = <T>(items: T[], keyOf: (item: T) => string, valuesOf: (item: T) => FieldValues) => {
  const seen = new Map<string, number>()
  return items.map((item): KeyedItem => {
    const key = keyOf(item)
    const rank = seen.get(key) ?? 0
    seen.set(key, rank + 1)
    return { key: `${key}#${rank}`, values: valuesOf(item) }
  })
}

/** List section held by a property of the content. */
const listOf = <K extends ListProperty>(
  property: K,
  section: {
    key: (item: CvContent[K][number]) => string
    name: (item: CvContent[K][number]) => string
    naming: DiffField | null
    fields: DiffField[]
  },
): ListSection => ({
  read: (content) =>
    keyed<CvContent[K][number]>(content[property], section.key, (item) => item as FieldValues),
  write: (content, items) => ({ ...content, [property]: items.map((item) => item.values) }),
  nameOf: (values) => section.name(values as CvContent[K][number]),
  naming: section.naming,
  fields: section.fields,
})

/** Sections made of a list of items. */
export const LIST_SECTIONS: Partial<Record<DiffSectionId, ListSection>> = {
  skills: listOf('skills', {
    key: (skill) => nameKey(skill.name),
    name: (skill) => skill.name,
    naming: 'name',
    fields: ['name', 'category', 'level', 'years'],
  }),
  languages: listOf('languages', {
    key: (language) => language.code,
    name: (language) => language.code,
    naming: null,
    fields: ['level'],
  }),
  education: listOf('education', {
    key: (education) => nameKey(education.degree),
    name: (education) => education.degree,
    naming: 'degree',
    fields: ['degree', 'school', 'year'],
  }),
  certifications: listOf('certifications', {
    key: (certification) => nameKey(certification.title),
    name: (certification) => certification.title,
    naming: 'title',
    fields: ['title', 'organization', 'obtainedOn', 'expiresOn'],
  }),
  experiences: listOf('experiences', {
    key: experienceKey,
    name: experienceLabel,
    naming: 'company',
    fields: ['company', 'title', 'startDate', 'endDate', 'contract', 'description', 'skills'],
  }),
  sectors: {
    read: (content) => keyed(content.sectors, nameKey, (name) => ({ name })),
    write: (content, items) => ({
      ...content,
      sectors: items.map((item) => String(item.values.name)),
    }),
    nameOf: (values) => String(values.name),
    naming: 'name',
    fields: ['name'],
  },
}

/** Whether two experiences of different keys are the same one, its company or its start date corrected. */
const isCorrected = (a: CvExperience, b: CvExperience): boolean => {
  if (a.kind !== b.kind) return false
  if (a.startDate === b.startDate) return true
  // Apart in time, two missions for one client are two experiences.
  const overlap =
    (!a.endDate || b.startDate <= a.endDate) && (!b.endDate || a.startDate <= b.endDate)
  return nameKey(experienceLabel(a)) === nameKey(experienceLabel(b)) && overlap
}

/** Whether two skills of different names are the same one, renamed or merged in the referential. */
const isRenamed = (a: CvSkill, b: CvSkill): boolean =>
  (a.referentialIds ?? []).some((id) => b.referentialIds?.includes(id))

/** Whether two items of different keys are the same one, for the sections where a key may change. */
const SAME_ITEM: Partial<Record<DiffSectionId, (a: FieldValues, b: FieldValues) => boolean>> = {
  skills: (a, b) => isRenamed(a as unknown as CvSkill, b as unknown as CvSkill),
  experiences: (a, b) => isCorrected(a as unknown as CvExperience, b as unknown as CvExperience),
}

/** Items of a section, a renamed skill or a corrected experience taking the key it has in `reference`. */
export const alignedItems = (
  section: DiffSectionId,
  items: KeyedItem[],
  reference: KeyedItem[],
): KeyedItem[] => {
  const isSame = SAME_ITEM[section]
  if (!isSame) return items
  const own = new Set(items.map((item) => item.key))
  const free = reference.filter((item) => !own.has(item.key))
  const known = new Set(reference.map((item) => item.key))
  return items.map((item) => {
    if (known.has(item.key)) return item
    const match = free.findIndex(({ values }) => isSame(values, item.values))
    const [found] = match < 0 ? [] : free.splice(match, 1)
    return found ? { ...item, key: found.key } : item
  })
}

/** Fields of the sections made of single values. */
const SINGLE_SECTIONS: Partial<Record<DiffSectionId, DiffField[]>> = {
  identity: ['firstName', 'lastName', 'yearsOfExperience', 'photoUrl'],
  jobTitle: ['jobTitle'],
  summary: ['summary'],
  aiExpertise: ['aiExpertise'],
  interests: ['interests'],
}

/** Text of a value, `null` when it is empty. */
const text = (value: unknown): string | null => {
  const written = Array.isArray(value) ? value.join(', ') : value
  if (typeof written === 'number') return String(written)
  return typeof written === 'string' && written !== '' ? written : null
}

/** Fields that differ between the version and the master CV, among those given. */
const changesBetween = (
  version: FieldValues,
  master: FieldValues,
  fields: DiffField[],
): DiffChange[] =>
  fields.flatMap((field) => {
    const [before, after] = [text(version[field]), text(master[field])]
    return before === after ? [] : [{ field, before, after }]
  })

/** One change of the master CV since a version was last compared to it. */
export interface MasterChange {
  id: string
  section: DiffSectionId
  kind: DiffKind
  /** Key of the item: the one it had in the source, or has in the master CV when it is new; `null` for a single-valued section. */
  key: string | null
  /** Fields the master CV changed. */
  fields: DiffField[]
  /** Values the master CV now holds, none for a removed item. */
  master: FieldValues
}

/** Change of the master CV, identified by what it changed. */
const masterChange = (values: Omit<MasterChange, 'id'>): MasterChange => {
  const { section, kind, key, fields, master } = values
  const signature = JSON.stringify([
    section,
    kind,
    key,
    fields.map((field) => [field, text(master[field])]),
  ])
  return { ...values, id: createHash('sha256').update(signature).digest('hex').slice(0, 16) }
}

/** Changes of a list: added and modified items in the order of the master CV, then those it no longer has. */
const listChanges = (
  section: DiffSectionId,
  list: ListSection,
  master: CvContent,
  source: CvContent,
): MasterChange[] => {
  const former = list.read(source)
  const before = new Map(former.map((item) => [item.key, item.values]))
  const now = alignedItems(section, list.read(master), former)
  const kept = new Set(now.map((item) => item.key))
  return [
    ...now.flatMap(({ key, values }) => {
      const previous = before.get(key)
      if (!previous)
        return [masterChange({ section, kind: 'added', key, fields: list.fields, master: values })]
      const fields = changesBetween(previous, values, list.fields).map((change) => change.field)
      return fields.length > 0
        ? [masterChange({ section, kind: 'modified', key, fields, master: values })]
        : []
    }),
    ...[...before.keys()]
      .filter((key) => !kept.has(key))
      .map((key) => masterChange({ section, kind: 'removed', key, fields: [], master: {} })),
  ]
}

/** What the master CV changed since `source`, the content a version was last compared to. */
export const masterChanges = (master: CvContent, source: CvContent): MasterChange[] =>
  DIFF_SECTION_IDS.flatMap((section) => {
    const list = LIST_SECTIONS[section]
    if (list) return listChanges(section, list, master, source)
    const fields = changesBetween(source, master, SINGLE_SECTIONS[section] ?? []).map(
      (change) => change.field,
    )
    return fields.length > 0
      ? [masterChange({ section, kind: 'modified', key: null, fields, master })]
      : []
  })

/** Filled fields of an item besides its name, none given when it has none. */
const detailsOf = (list: ListSection, values: FieldValues): Pick<DiffEntry, 'details'> => {
  const details = list.fields.flatMap((field) => {
    const value = text(values[field])
    // The start date already goes with the name.
    const named = field === list.naming || field === 'startDate'
    return value === null || named ? [] : [{ field, value }]
  })
  return details.length > 0 ? { details } : {}
}

/** What names an item: its name, and the first day of an experience. */
const namingOf = (
  section: DiffSectionId,
  list: ListSection,
  values: FieldValues,
): Pick<DiffEntry, 'name' | 'startDate'> => ({
  name: list.nameOf(values),
  ...(section === 'experiences' ? { startDate: (values as Partial<CvExperience>).startDate } : {}),
})

/** Items of a version, or of its source, in which the item of a change is found by its key, even once corrected. */
export const itemsFor = (
  { section, kind, key, master }: MasterChange,
  list: ListSection,
  content: CvContent,
  source: CvContent,
): KeyedItem[] => {
  const former = list.read(source)
  const added = kind === 'added' ? [{ key: key ?? '', values: master }] : []
  return alignedItems(section, list.read(content), [...former, ...added])
}

/** A version as compared to the master CV: its content, and the master content it was last compared to. */
export interface ComparedVersion {
  content: CvContent
  sourceContent: CvContent
}

/** Difference a change of the master CV makes with the version, or `null` when the version has nothing to take. */
const entryOf = (
  change: MasterChange,
  { content: version, sourceContent }: ComparedVersion,
): DiffEntry | null => {
  const { id, section, kind, key, fields, master } = change
  const list = LIST_SECTIONS[section]
  if (!list) {
    const changes = changesBetween(version, master, fields)
    return changes.length > 0 ? { id, kind: 'modified', changes } : null
  }
  const held = itemsFor(change, list, version, sourceContent).find(
    (item) => item.key === key,
  )?.values
  if (kind === 'removed')
    return held ? { id, kind, ...namingOf(section, list, held), ...detailsOf(list, held) } : null
  // Refused or dropped earlier, an item the master CV changes is offered again, whole.
  if (!held)
    return { id, kind: 'added', ...namingOf(section, list, master), ...detailsOf(list, master) }
  const changes = changesBetween(held, master, fields)
  return changes.length > 0
    ? { id, kind: 'modified', ...namingOf(section, list, master), changes }
    : null
}

/** What the version has to take from the master CV, or to refuse; empty when nothing is left to decide. */
export const diffVersion = (master: CvContent, version: ComparedVersion): DiffSection[] => {
  const sections = new Map<DiffSectionId, DiffEntry[]>()
  for (const change of masterChanges(master, version.sourceContent)) {
    const entry = entryOf(change, version)
    if (entry) sections.set(change.section, [...(sections.get(change.section) ?? []), entry])
  }
  return [...sections].map(([section, entries]) => ({ section, entries }))
}
