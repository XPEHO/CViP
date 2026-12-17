/** Wording of the differences between a version and the master CV; no Vue and no network. */
import { SECTION_LABELS } from '@/api/cv/cv.api'
import type { DiffField, DiffKind, DiffSectionId } from '@/api/cv/cv.api'

/** Labels of the sections a difference falls in: those of the CV sections, plus the ones a version edits as fields. */
export const DIFF_SECTION_LABELS: Record<DiffSectionId, string> = {
  identity: 'Identité',
  jobTitle: 'Titre',
  summary: SECTION_LABELS.summary,
  aiExpertise: SECTION_LABELS.aiExpertise,
  skills: SECTION_LABELS.skills,
  languages: SECTION_LABELS.languages,
  education: SECTION_LABELS.education,
  certifications: SECTION_LABELS.certifications,
  experiences: SECTION_LABELS.experience,
  sectors: SECTION_LABELS.sectors,
  interests: SECTION_LABELS.interests,
}

/** Labels of the kinds of difference when shown beside the item of the version they concern. */
export const DIFF_KIND_LABELS: Record<DiffKind, string> = {
  added: 'Ajouté au CV maître',
  modified: 'Modifié dans le CV maître',
  removed: 'Supprimé du CV maître',
}

/** Sign drawn before each kind, so that the kind never rests on colour alone. */
export const DIFF_KIND_MARKS: Record<DiffKind, string> = {
  added: '+',
  modified: '~',
  removed: '−',
}

/** Labels of the fields of an item or of a single-valued section, as the forms of the CV word them. */
export const DIFF_FIELD_LABELS: Record<DiffField, string> = {
  firstName: 'Prénom',
  lastName: 'Nom',
  yearsOfExperience: 'Années d’expérience',
  photoUrl: 'Photo',
  jobTitle: 'Intitulé de poste',
  summary: 'Résumé',
  aiExpertise: 'Usage professionnel de l’IA',
  interests: SECTION_LABELS.interests,
  category: 'Catégorie',
  level: 'Niveau',
  years: 'Années de pratique',
  school: 'École',
  year: 'Année',
  organization: 'Organisme',
  obtainedOn: 'Obtenue le',
  expiresOn: 'Expire le',
  title: 'Rôle',
  endDate: 'Fin',
  description: 'Tâches réalisées',
  skills: 'Environnement technique',
}

/** French names of the language codes. */
const LANGUAGE_NAMES = new Intl.DisplayNames('fr', { type: 'language' })

/** Name of an entry as shown: a language by its name, nothing for a single-valued section (its one entry has no name). */
export const entryLabel = (section: DiffSectionId, name: string | undefined): string | null => {
  if (name === undefined) return null
  if (section === 'languages') return LANGUAGE_NAMES.of(name) ?? name
  return name
}

/** How a comparison reads: word by word, line by line, or the two values given whole because the text was rewritten. */
export type DiffMode = 'words' | 'lines' | 'replaced'

/** Part of a text compared with the master CV: kept, only in the master CV (added) or only in the version (removed). */
interface DiffSegment {
  kind: 'same' | 'added' | 'removed'
  text: string
}

/** Most cells the comparison of two texts may fill; past it the whole text counts as replaced. */
const MAX_CELLS = 4_000_000

/** Tokens of a text: its lines, or its words, spaces and marks of punctuation. */
const tokensOf = (text: string, mode: 'lines' | 'words'): string[] =>
  text === ''
    ? []
    : mode === 'lines'
      ? text.split('\n')
      : text.split(/(\s+|[,;:.!?()])/).filter(Boolean)

/** Pairs of equal tokens of the two lists, by the longest common subsequence; an unchanged start and end are paired without filling a table. */
const matches = (a: string[], b: string[]): [number, number][] => {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const pairs: [number, number][] = Array.from({ length: start }, (_, i) => [i, i])
  const width = endB - start + 1
  // Past the cap the changed middle counts as replaced.
  if (width * (endA - start + 1) <= MAX_CELLS) {
    const table = new Uint32Array((endA - start + 1) * width)
    for (let i = endA - start - 1; i >= 0; i--)
      for (let j = endB - start - 1; j >= 0; j--)
        table[i * width + j] =
          a[start + i] === b[start + j]
            ? table[(i + 1) * width + j + 1]! + 1
            : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!)
    for (let i = 0, j = 0; i < endA - start && j < endB - start;) {
      if (a[start + i] === b[start + j]) pairs.push([start + i++, start + j++])
      else if (table[(i + 1) * width + j]! >= table[i * width + j + 1]!) i++
      else j++
    }
  }
  for (let k = 0; endA + k < a.length; k++) pairs.push([endA + k, endB + k])
  return pairs
}

/** Text as lines (when one of the two has several) or as words, each part kept, added or removed; the master CV is the source. */
export const diffText = (
  before: string | null,
  after: string | null,
): { mode: DiffMode; segments: DiffSegment[] } => {
  const old = before ?? ''
  const current = after ?? ''
  const mode = old.includes('\n') || current.includes('\n') ? 'lines' : 'words'
  const a = tokensOf(old, mode)
  const b = tokensOf(current, mode)
  const pairs = matches(a, b)
  if (mode === 'words') {
    /** Whether a token is a word rather than a space or a mark. */
    const isWord = (token: string): boolean => /[\p{L}\p{N}]/u.test(token)
    const total = Math.max(a.filter(isWord).length, b.filter(isWord).length)
    const kept = pairs.filter(([i]) => isWord(a[i]!)).length
    // Rewritten text: word by word it would read as confetti, so both values are given whole, one under the other.
    if (total >= 3 && kept / total < 0.5)
      return {
        mode: 'replaced',
        segments: [
          ...(old ? [{ kind: 'removed' as const, text: old }] : []),
          ...(current ? [{ kind: 'added' as const, text: current }] : []),
        ],
      }
  }
  const segments: DiffSegment[] = []
  /** Adds a token, joined to the previous part of the same kind when the text runs on a line. */
  const push = (kind: DiffSegment['kind'], text: string): void => {
    const last = segments.at(-1)
    if (mode === 'words' && last?.kind === kind) last.text += text
    else segments.push({ kind, text })
  }
  let i = 0
  let j = 0
  for (const [pi, pj] of [...pairs, [a.length, b.length] as [number, number]]) {
    while (i < pi) push('removed', a[i++]!)
    while (j < pj) push('added', b[j++]!)
    if (pi < a.length) push('same', a[i]!)
    i++
    j++
  }
  return { mode, segments }
}
