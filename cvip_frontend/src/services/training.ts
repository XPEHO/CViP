/** Degrees and certifications of a CV seen as one list of entries: rows and edits that return a new content. */
import type { CvContent } from '@/api/cv/cv.api'
import { putAt, removeAt } from './list'

/** Section of an entry: initial education (degree) or continuing training and certification. */
export type TrainingKind = 'degree' | 'certification'

/** Place of an entry in the CV: its section and its index there. */
export interface TrainingRef {
  kind: TrainingKind
  index: number
}

/** Entry being added or edited; the fields that do not apply to its kind are ignored. */
export interface TrainingDraft {
  kind: TrainingKind
  /** Degree or certification title. */
  title: string
  /** School of a degree, organization of a certification. */
  organization: string | null
  /** Year of a degree. */
  year: number | null
  obtained_on: string | null
  expires_on: string | null
}

/** Entry as listed: where it is in the CV, and when it was obtained. */
export interface TrainingRow {
  ref: TrainingRef
  /** Sorting key: the date or year of obtention, empty when unknown. */
  sortKey: string
}

/** Blank entry of a kind (certification by default). */
export function emptyDraft(kind: TrainingKind = 'certification'): TrainingDraft {
  return { kind, title: '', organization: null, year: null, obtained_on: null, expires_on: null }
}

/** Entries of the CV, the most recently obtained first, undated ones last. */
export function trainingRows(
  content: Pick<CvContent, 'education' | 'certifications'>,
): TrainingRow[] {
  const degrees = content.education.map((degree, index): TrainingRow => ({
    ref: { kind: 'degree', index },
    sortKey: degree.year === null ? '' : String(degree.year),
  }))
  const certifications = content.certifications.map((certification, index): TrainingRow => ({
    ref: { kind: 'certification', index },
    sortKey: certification.obtained_on ?? '',
  }))
  return [...certifications, ...degrees].sort((a, b) => b.sortKey.localeCompare(a.sortKey))
}

/** Editable copy of an entry of the CV. */
export function draftOf(content: CvContent, ref: TrainingRef): TrainingDraft {
  if (ref.kind === 'degree') {
    const degree = content.education[ref.index]!
    return {
      ...emptyDraft('degree'),
      title: degree.degree,
      organization: degree.school,
      year: degree.year,
    }
  }
  return { kind: 'certification', year: null, ...content.certifications[ref.index]! }
}

/** New content with the draft added (`ref` null) or put in place of the entry `ref`. */
export function withDraft(
  content: CvContent,
  draft: TrainingDraft,
  ref: TrainingRef | null,
): CvContent {
  const index = ref?.index ?? null
  const title = draft.title.trim()
  const organization = draft.organization?.trim() || null
  if (draft.kind === 'degree') {
    const degree = { degree: title, school: organization, year: draft.year }
    return { ...content, education: putAt(content.education, degree, index) }
  }
  const certification = {
    title,
    organization,
    obtained_on: draft.obtained_on,
    expires_on: draft.expires_on,
  }
  return { ...content, certifications: putAt(content.certifications, certification, index) }
}

/** New content without the entry `ref`. */
export function withoutEntry(content: CvContent, ref: TrainingRef): CvContent {
  return ref.kind === 'degree'
    ? { ...content, education: removeAt(content.education, ref.index) }
    : { ...content, certifications: removeAt(content.certifications, ref.index) }
}
