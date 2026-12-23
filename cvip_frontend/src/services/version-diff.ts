/** Wording of the differences between a version and the master CV; no Vue and no network. */
import { CONTRACT_LABELS } from '@/api/cv/cv.api'
import type {
  DiffEntry,
  DiffField,
  DiffKind,
  DiffSectionId,
  ExperienceContract,
} from '@/api/cv/cv.api'
import { formatMonth } from '@/utils/date'
import { monthPeriodText } from './period'
import { levelText } from './skills'
import { countOf } from './text'

/** What a difference concerns, with the ending its participle takes. */
const NOUNS: Record<DiffSectionId, [noun: string, ending: '' | 'e' | 's']> = {
  identity: ['Identité', 'e'],
  jobTitle: ['Titre du CV', ''],
  summary: ['Synthèse', 'e'],
  aiExpertise: ['Expertise IA', 'e'],
  skills: ['Compétence', 'e'],
  languages: ['Langue', 'e'],
  education: ['Diplôme', ''],
  certifications: ['Certification', 'e'],
  experiences: ['Expérience', 'e'],
  sectors: ['Secteur', ''],
  interests: ['Centres d’intérêt', 's'],
}

/** Labels of the kinds of difference. */
export const DIFF_KIND_LABELS: Record<DiffKind, string> = {
  added: 'Ajouté',
  modified: 'Modifié',
  removed: 'Retiré',
}

/** Labels of the fields of an item or of a single-valued section, as the forms of the CV word them. */
export const DIFF_FIELD_LABELS: Record<DiffField, string> = {
  firstName: 'Prénom',
  lastName: 'Nom',
  yearsOfExperience: 'Années d’expérience',
  photoUrl: 'Photo',
  jobTitle: 'Titre du CV',
  summary: 'Synthèse',
  aiExpertise: 'Usage professionnel de l’IA',
  interests: 'Centres d’intérêt',
  name: 'Nom',
  degree: 'Diplôme',
  company: 'Entreprise',
  category: 'Catégorie',
  level: 'Niveau',
  years: 'Années de pratique',
  school: 'École',
  year: 'Année',
  organization: 'Organisme',
  obtainedOn: 'Obtenue le',
  expiresOn: 'Expire le',
  title: 'Poste',
  startDate: 'Début',
  endDate: 'Fin',
  contract: 'Alternance ou stage',
  description: 'Tâches réalisées',
  skills: 'Environnement technique',
}

/** French names of the languages, built once: the choice of a language asks for a hundred. */
const LANGUAGE_NAMES = new Intl.DisplayNames('fr', { type: 'language' })

/** Name of a language from its code, with a capital. */
export function languageName(code: string): string {
  const name = LANGUAGE_NAMES.of(code) ?? code
  return name.charAt(0).toLocaleUpperCase('fr') + name.slice(1)
}

/** Name of an item as shown, a language by its name in French; nothing for a single-valued section. */
export function entryLabel(section: DiffSectionId, name: string | undefined): string | null {
  if (name === undefined) return null
  return section === 'languages' ? languageName(name) : name
}

/** Value of a field as the CV writes it, a dash for nothing. */
export function diffValue(field: DiffField, value: string | null): string {
  if (field === 'endDate') return value ? formatMonth(value) : 'En cours'
  if (!value) return '—'
  if (field === 'photoUrl') return 'Une photo'
  if (field === 'contract') return CONTRACT_LABELS[value as ExperienceContract]
  if (field === 'level' && /^\d$/.test(value)) return levelText(Number(value), new Map())
  if (field === 'years' || field === 'yearsOfExperience') return countOf(Number(value), 'an', 'ans')
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatMonth(value) : value
}

/** Fields left out of the line that sums up an item: too long, or of no help to choose. */
const LEFT_OUT: ReadonlySet<DiffField> = new Set(['category', 'description', 'skills', 'expiresOn'])

/** One line on an item the master CV added or removed. */
function detailOf(
  section: DiffSectionId,
  { name, start_date: start, details = [] }: DiffEntry,
): string {
  if (section === 'experiences') {
    /** Value of a field of the experience, if filled. */
    const read = (field: DiffField) => details.find((detail) => detail.field === field)?.value
    const period = start && monthPeriodText(start, read('endDate') ?? null)
    const contract = read('contract')
    const words = contract && diffValue('contract', contract).toLowerCase()
    return [read('title'), name, words, period].filter(Boolean).join(', ')
  }
  const values = details
    .filter(({ field }) => !LEFT_OUT.has(field))
    .map(({ field, value }) => diffValue(field, value).replace(/^Niveau/, 'niveau'))
  return [entryLabel(section, name), ...values].filter(Boolean).join(', ')
}

/** Words of a difference: its title, what was added or removed in one line, and what tells it apart from the others. */
export function gapText(
  section: DiffSectionId,
  gap: DiffEntry,
): { title: string; detail: string | null; subject: string } {
  const label = entryLabel(section, gap.name)
  const rewritten =
    section === 'experiences' && gap.changes?.every(({ field }) => field === 'description')
  const [noun, ending] = rewritten ? (['Texte', ''] as const) : NOUNS[section]
  const title = `${noun} ${DIFF_KIND_LABELS[gap.kind].toLowerCase()}${ending}`
  const named = label ? `${title}, ${label}` : title
  // Two experiences in the same company have the same name.
  const subject = gap.start_date ? `${named}, ${formatMonth(gap.start_date)}` : named
  return gap.kind === 'modified'
    ? { title: named, detail: null, subject }
    : { title, detail: detailOf(section, gap), subject }
}
