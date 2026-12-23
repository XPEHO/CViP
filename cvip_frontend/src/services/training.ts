/** Degrees and certifications of a CV seen as one list of entries: rows, counters, and edits that return a new content. */
import type { CvContent } from '@/api/cv/cv.api'
import { formatMonth } from '@/utils/date'
import { isExpired, isExpiringSoon } from './certification'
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

/** Entry as listed: what it is, where it comes from and when it was obtained. */
export interface TrainingRow {
  ref: TrainingRef
  title: string
  /** Kind of entry, then its school or organization: `Diplôme · Université fictive`. */
  subtitle: string
  /** Year of a degree, `MM/YYYY` of a certification. */
  obtained: string | null
  /** Expiry date of a certification, `null` for a degree or a certification that never expires. */
  expiresOn: string | null
  /** Sorting key: the date or year of obtention, empty when unknown. */
  sortKey: string
}

/** Number of entries of each kind and of certifications to watch. */
export interface TrainingCounts {
  degrees: number
  certifications: number
  expired: number
  expiringSoon: number
}

/** Blank entry of a kind (certification by default). */
export function emptyDraft(kind: TrainingKind = 'certification'): TrainingDraft {
  return { kind, title: '', organization: null, year: null, obtained_on: null, expires_on: null }
}

/** Entries of the CV, the most recently obtained first, undated ones last. */
export function trainingRows(
  content: Pick<CvContent, 'education' | 'certifications'>,
): TrainingRow[] {
  /** Kind of entry followed by where it comes from, when known. */
  const subtitle = (kind: string, from: string | null) => (from ? `${kind} · ${from}` : kind)
  const degrees = content.education.map((degree, index): TrainingRow => {
    const year = degree.year === null ? null : String(degree.year)
    return {
      ref: { kind: 'degree', index },
      title: degree.degree,
      subtitle: subtitle('Diplôme', degree.school),
      obtained: year,
      expiresOn: null,
      sortKey: year ?? '',
    }
  })
  const certifications = content.certifications.map((certification, index): TrainingRow => ({
    ref: { kind: 'certification', index },
    title: certification.title,
    subtitle: subtitle('Certification', certification.organization),
    obtained: certification.obtained_on ? formatMonth(certification.obtained_on) : null,
    expiresOn: certification.expires_on,
    sortKey: certification.obtained_on ?? '',
  }))
  return [...certifications, ...degrees].sort((a, b) => b.sortKey.localeCompare(a.sortKey))
}

/** Counters of the screen, the expiry being judged on `today` (`YYYY-MM-DD`). */
export function trainingCounts(content: CvContent, today: string): TrainingCounts {
  const expiries = content.certifications.map((certification) => certification.expires_on)
  return {
    degrees: content.education.length,
    certifications: content.certifications.length,
    expired: expiries.filter((date) => isExpired(date, today)).length,
    expiringSoon: expiries.filter((date) => isExpiringSoon(date, today)).length,
  }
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
