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
  key: 'Compétence clé',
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
const tokensOf = (text: string, mode: 'lines' | 'words'): string[] => {
  if (text === '') return []
  return mode === 'lines' ? text.split('\n') : text.split(/(\s+|[,;:.!?()])/).filter(Boolean)
}

/** Length of the unchanged start of two token lists. */
const commonStart = (a: string[], b: string[]): number => {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  return start
}

/** Number of unchanged tokens at the end of two lists, past their first `start` ones. */
const commonEnd = (a: string[], b: string[], start: number): number => {
  let end = 0
  while (
    a.length - end > start &&
    b.length - end > start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  )
    end++
  return end
}

/** Pairs of equal tokens of two lists, by the longest common subsequence: a table filled from the end, then followed from the start. */
const subsequencePairs = (a: string[], b: string[]): [number, number][] => {
  const width = b.length + 1
  const table = new Uint32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i * width + j] =
        a[i] === b[j]
          ? table[(i + 1) * width + j + 1]! + 1
          : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!)
  const pairs: [number, number][] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) pairs.push([i++, j++])
    else if (table[(i + 1) * width + j]! >= table[i * width + j + 1]!) i++
    else j++
  }
  return pairs
}

/** Pairs of equal tokens of the two lists; an unchanged start and end are paired without filling a table, and past the cap the changed middle counts as replaced. */
const matches = (a: string[], b: string[]): [number, number][] => {
  const start = commonStart(a, b)
  const end = commonEnd(a, b, start)
  const middleA = a.slice(start, a.length - end)
  const middleB = b.slice(start, b.length - end)
  const pairs: [number, number][] = Array.from({ length: start }, (_, i) => [i, i])
  if ((middleA.length + 1) * (middleB.length + 1) <= MAX_CELLS)
    for (const [i, j] of subsequencePairs(middleA, middleB)) pairs.push([start + i, start + j])
  for (let k = end; k > 0; k--) pairs.push([a.length - k, b.length - k])
  return pairs
}

/** Whether a token is a word rather than a space or a mark. */
const isWord = (token: string): boolean => /[\p{L}\p{N}]/u.test(token)

/** Whether a text was rewritten rather than edited: fewer than half of its words are kept. */
const isRewritten = (a: string[], b: string[], pairs: [number, number][]): boolean => {
  const total = Math.max(a.filter(isWord).length, b.filter(isWord).length)
  const kept = pairs.filter(([i]) => isWord(a[i]!)).length
  return total >= 3 && kept / total < 0.5
}

/** Parts of two token lists, each kept, added or removed; the tokens of a line of words are joined when they follow each other. */
const segmentsOf = (
  a: string[],
  b: string[],
  pairs: [number, number][],
  joined: boolean,
): DiffSegment[] => {
  const segments: DiffSegment[] = []
  /** Adds a token, joined to the previous part of the same kind when asked. */
  const push = (kind: DiffSegment['kind'], text: string): void => {
    const last = segments.at(-1)
    if (joined && last?.kind === kind) last.text += text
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
  return segments
}

/** Text of a value that may be missing. */
const textOf = (value: string | null): string => value ?? ''

/** Text as lines (when one of the two has several) or as words, each part kept, added or removed; the master CV is the source. */
export const diffText = (
  before: string | null,
  after: string | null,
): { mode: DiffMode; segments: DiffSegment[] } => {
  const old = textOf(before)
  const current = textOf(after)
  const mode = old.includes('\n') || current.includes('\n') ? 'lines' : 'words'
  const a = tokensOf(old, mode)
  const b = tokensOf(current, mode)
  const pairs = matches(a, b)
  // Rewritten text: word by word it would read as confetti, so both values are given whole, one under the other.
  if (mode === 'words' && isRewritten(a, b, pairs)) {
    const whole: DiffSegment[] = []
    if (old) whole.push({ kind: 'removed', text: old })
    if (current) whole.push({ kind: 'added', text: current })
    return { mode: 'replaced', segments: whole }
  }
  return { mode, segments: segmentsOf(a, b, pairs, mode === 'words') }
}
