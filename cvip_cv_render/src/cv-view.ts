/** View of a CV: what the XPEHO template draws, in reading order, computed once for the HTML page and the PDF. */
import { CV_SECTION_IDS, MAX_FEATURED_CATEGORIES, MAX_SKILL_LEVEL } from './cv-document.ts'
import type {
  CefrLevel,
  CvContact,
  CvDocument,
  CvExperience,
  CvSectionId,
  CvSkill,
} from './cv-document.ts'
import { parseMarkdown } from './markdown.ts'
import type { MdBlock } from './markdown.ts'

/** Category of the skills that have none in the referential. */
export const OTHER_SKILLS = 'Autres compétences'

/** Key figure under the summary (`7 ans` / `Expérience globale`). */
export interface CvTile {
  value: string
  label: string
}

/** Skill as shown in a chip; `details` gives the level and years in words. */
export interface SkillView {
  name: string
  details: string
}

/** Period of an entry: ISO values for `<time>`, French labels for the eye. */
export interface PeriodView {
  start: { iso: string; label: string }
  end: { iso: string; label: string } | null
}

/** Experience card. */
export interface ExperienceView {
  title: string
  company: string
  period: PeriodView
  description: MdBlock[]
  environment: string[]
}

/** Dated entry of the training cards (degree, certification, language). */
export interface TrainingEntryView {
  title: string
  details: string
  /** Badge on the right: a year (with its ISO value, for `<time>`) or a CEFR level (`iso` null). */
  badge: { label: string; iso: string | null } | null
  /** Colour of the badge: green for a degree year, blue for a language level, grey otherwise. */
  badgeTone: 'degree' | 'language' | 'neutral'
}

/** Card of the training section. */
export interface TrainingCardView {
  title: string
  entries: TrainingEntryView[]
}

/** Section of the CV, in reading order; every section has content (an empty section is left out). */
export type SectionView =
  | { kind: 'text'; id: string; title: string; body: MdBlock[] }
  | {
      kind: 'skills'
      id: string
      title: string
      groups: { category: string; skills: SkillView[] }[]
    }
  | { kind: 'experiences'; id: string; title: string; experiences: ExperienceView[] }
  | { kind: 'training'; id: string; title: string; cards: TrainingCardView[] }
  | { kind: 'chips'; id: string; title: string; items: string[] }

/** Everything the template draws for one CV. */
export interface CvView {
  name: string
  photoUrl: string | null
  jobTitle: string
  /** Line under the title: years of experience and skills put forward. */
  subtitle: string
  contact: CvContact | null
  /** Summary, in the card under the header (left out when hidden or empty). */
  summary: MdBlock[]
  tiles: CvTile[]
  sections: SectionView[]
}

/** Titles of the sections, as read (the template capitalizes them). */
export const SECTION_TITLES = {
  summary: 'Profil',
  skills: 'Compétences techniques & méthodologiques',
  aiExpertise: 'Expertise IA & développement augmenté',
  missions: 'Parcours professionnel',
  previous: 'Expériences antérieures',
  training: 'Formations, certifications & langues',
  education: 'Diplômes & cursus',
  certifications: 'Formations continues & certifications',
  languages: 'Langues',
  certificationsAndLanguages: 'Formations continues & langues',
  sectors: "Secteurs d'activité",
  interests: "Centres d'intérêt",
} as const

/** Fixed texts of the template, shared by the HTML page and the PDF. */
export const LABELS = {
  summary: `${SECTION_TITLES.summary} :`,
  ongoing: 'En cours',
  environment: 'Environnement :',
  contact: 'Ingénieur d’affaires :',
} as const

/** French names of the CEFR levels. */
const CEFR_NAMES: Record<CefrLevel, string> = {
  A1: 'découverte',
  A2: 'intermédiaire',
  B1: 'seuil',
  B2: 'avancé',
  C1: 'autonome',
  C2: 'maîtrise',
}

/** Language names in French. */
const languageNames = new Intl.DisplayNames(['fr'], { type: 'language' })

/** Name of a language in French, capitalized (`en` → `Anglais`). */
const languageName = (code: string): string => {
  const name = languageNames.of(code) ?? code
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** `Jean Dupont` → `J. D.` */
const initials = (firstName: string, lastName: string): string =>
  [firstName, lastName]
    .map((part) => part.trim().charAt(0).toUpperCase())
    .filter(Boolean)
    .map((letter) => `${letter}.`)
    .join(' ')

/** Number of years in words (`1 an`, `6 ans`). */
const yearsLabel = (years: number): string => (years > 1 ? `${years} ans` : `${years} an`)

/** Level and years of a skill in words (`Niveau 4/5 · 6 ans`), so they never rely on colour alone. */
const skillDetails = ({ level, years }: CvSkill): string =>
  [
    level === null ? '' : `Niveau ${level}/${MAX_SKILL_LEVEL}`,
    years === null ? '' : yearsLabel(years),
  ]
    .filter(Boolean)
    .join(' · ')

/** `2023-01-15` → month in ISO (`2023-01`) and in French (`01/2023`). */
const month = (date: string) => ({
  iso: date.slice(0, 7),
  label: `${date.slice(5, 7)}/${date.slice(0, 4)}`,
})

/** Year badge of a training entry, if the year is known. */
const yearBadge = (year: string | null | undefined): TrainingEntryView['badge'] =>
  year ? { label: year, iso: year } : null

/** `2027-03-01` → `01/03/2027`. */
const frenchDate = (date: string): string => date.split('-').reverse().join('/')

/** Experience card of an experience. */
const experienceView = (experience: CvExperience): ExperienceView => ({
  title: experience.title,
  company: experience.company,
  period: {
    start: month(experience.startDate),
    end: experience.endDate === null ? null : month(experience.endDate),
  },
  description: parseMarkdown(experience.description),
  environment: experience.skills,
})

/** Rank of a skill in the list: put forward by the version, then key, then the others. */
const skillRank = (skill: CvSkill): number => {
  if (skill.featured) return 0
  return skill.key ? 1 : 2
}

/** Visible skills by rank, in their order within a rank. */
const orderedSkills = (skills: CvSkill[]): CvSkill[] =>
  skills.filter((skill) => !skill.hidden).sort((a, b) => skillRank(a) - skillRank(b))

/** Skills grouped by category, categories in the order of their first skill. */
const skillGroups = (skills: CvSkill[]) => {
  const groups = new Map<string, SkillView[]>()
  for (const skill of skills) {
    const category = skill.category ?? OTHER_SKILLS
    const group = groups.get(category) ?? []
    group.push({ name: skill.name, details: skillDetails(skill) })
    groups.set(category, group)
  }
  return [...groups].map(([category, items]) => ({ category, skills: items }))
}

/** Layout order with the sections it misses appended, so that no section can be lost. */
const fullOrder = (order: CvSectionId[]): CvSectionId[] => [
  ...order,
  ...CV_SECTION_IDS.filter((id) => !order.includes(id)),
]

/** Sections of the training card group, merged into one section where the first of them comes. */
const TRAINING_IDS: ReadonlySet<CvSectionId> = new Set(['education', 'certifications', 'languages'])

/** Content of a CV document. */
type CvContent = CvDocument['content']

/** Whether a section is shown in the version being rendered. */
type IsVisible = (id: CvSectionId) => boolean

/** Line under the job title: years of experience and skills put forward. */
const subtitleOf = (content: CvContent, featured: CvSkill[]): string =>
  [
    content.yearsOfExperience === null
      ? ''
      : `${yearsLabel(content.yearsOfExperience)} d'expérience`,
    featured.length ? `Spécialiste ${featured.map((skill) => skill.name).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' • ')

/** Key figures: the years of experience, then each featured category with its first skills. */
const tilesOf = (content: CvContent, featuredCategories: string[], skills: CvSkill[]): CvTile[] => {
  const tiles: CvTile[] = []
  if (content.yearsOfExperience !== null) {
    tiles.push({ value: yearsLabel(content.yearsOfExperience), label: 'Expérience globale' })
  }
  for (const category of featuredCategories.slice(0, MAX_FEATURED_CATEGORIES)) {
    const names = skills.filter((skill) => skill.category === category).map((skill) => skill.name)
    if (names.length > 0) tiles.push({ value: category, label: names.slice(0, 3).join(' / ') })
  }
  return tiles
}

/** Training entries of the certifications. */
const certificationEntries = (content: CvContent): TrainingEntryView[] =>
  content.certifications.map((certification) => ({
    title: certification.title,
    details: [
      certification.organization ?? '',
      certification.expiresOn ? `Valable jusqu'au ${frenchDate(certification.expiresOn)}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    badge: yearBadge(certification.obtainedOn?.slice(0, 4)),
    badgeTone: 'neutral',
  }))

/** Training entries of the languages. */
const languageEntries = (content: CvContent): TrainingEntryView[] =>
  content.languages.map((language) => ({
    title: languageName(language.code),
    details: `Niveau ${CEFR_NAMES[language.level]}`,
    badge: { label: language.level, iso: null },
    badgeTone: 'language',
  }))

/** Training entries of the degrees. */
const educationEntries = (content: CvContent): TrainingEntryView[] =>
  content.education.map((education) => ({
    title: education.degree,
    details: education.school ?? '',
    badge: yearBadge(education.year === null ? null : String(education.year)),
    badgeTone: 'degree',
  }))

/** Title of the card shared by certifications and languages, after what it holds. */
const secondCardTitle = (hasCertifications: boolean, hasLanguages: boolean): string => {
  if (!hasCertifications) return SECTION_TITLES.languages
  return hasLanguages ? SECTION_TITLES.certificationsAndLanguages : SECTION_TITLES.certifications
}

/** Training section (degrees, certifications, languages), or null when all of it is hidden or empty. */
const trainingSection = (content: CvContent, visible: IsVisible): SectionView | null => {
  const certifications = visible('certifications') ? certificationEntries(content) : []
  const languages = visible('languages') ? languageEntries(content) : []
  const cards: TrainingCardView[] = [
    {
      title: SECTION_TITLES.education,
      entries: visible('education') ? educationEntries(content) : [],
    },
    // Certifications and languages share the second card, so that the section is two cards side by side.
    {
      title: secondCardTitle(certifications.length > 0, languages.length > 0),
      entries: [...certifications, ...languages],
    },
  ].filter((card) => card.entries.length > 0)
  return cards.length > 0
    ? { kind: 'training', id: 'training', title: SECTION_TITLES.training, cards }
    : null
}

/** Experience sections: missions, then previous experiences, each left out when empty. */
const experienceSections = (content: CvContent): SectionView[] =>
  (['mission', 'previous'] as const).flatMap((kind): SectionView[] => {
    const experiences = content.experiences
      .filter((experience) => !experience.hidden && experience.kind === kind)
      .map(experienceView)
    if (experiences.length === 0) return []
    const key = kind === 'mission' ? 'missions' : 'previous'
    return [{ kind: 'experiences', id: key, title: SECTION_TITLES[key], experiences }]
  })

/** Sections drawn for a visible section id outside the training group (none when it is empty). */
const sectionsOf = (id: CvSectionId, content: CvContent, skills: CvSkill[]): SectionView[] => {
  switch (id) {
    case 'skills':
      return skills.length > 0
        ? [{ kind: 'skills', id, title: SECTION_TITLES.skills, groups: skillGroups(skills) }]
        : []
    case 'aiExpertise':
    case 'interests': {
      const body = parseMarkdown(content[id])
      return body.length > 0 ? [{ kind: 'text', id, title: SECTION_TITLES[id], body }] : []
    }
    case 'experience':
      return experienceSections(content)
    case 'sectors':
      return content.sectors.length > 0
        ? [{ kind: 'chips', id, title: SECTION_TITLES.sectors, items: content.sectors }]
        : []
    default:
      // The summary is drawn in the header card, not as a section.
      return []
  }
}

/** View of a CV document; `contact` is the business engineer who sends it, if any. */
export const toCvView = (document: CvDocument, contact: CvContact | null = null): CvView => {
  const { content, layout } = document
  const hidden = new Set(layout.hidden)
  /** Whether a section is shown in this version. */
  const visible: IsVisible = (id) => !hidden.has(id)
  const skills = orderedSkills(content.skills)

  const sections: SectionView[] = []
  let trainingPlaced = false
  for (const id of fullOrder(layout.order)) {
    if (TRAINING_IDS.has(id)) {
      if (trainingPlaced) continue
      trainingPlaced = true
      const training = trainingSection(content, visible)
      if (training) sections.push(training)
    } else if (visible(id)) {
      sections.push(...sectionsOf(id, content, skills))
    }
  }

  return {
    name: layout.anonymized
      ? initials(content.firstName, content.lastName)
      : `${content.firstName} ${content.lastName}`.trim(),
    // Only an embedded image: a URL would make the page and the PDF fetch it from a third-party host.
    photoUrl:
      !layout.anonymized && content.photoUrl?.startsWith('data:image/') ? content.photoUrl : null,
    jobTitle: content.jobTitle,
    subtitle: subtitleOf(
      content,
      skills.filter((skill) => skill.featured),
    ),
    contact,
    summary: visible('summary') ? parseMarkdown(content.summary) : [],
    tiles: tilesOf(content, layout.featuredCategories, skills),
    sections,
  }
}
