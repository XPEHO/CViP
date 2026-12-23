/** Changes of a commercial version being edited: each function returns a new draft, nothing is changed in place. */
import type { CvContent, CvExperience, CvLayout, CvSectionId, CvSkill } from '@/api/cv/cv.api'
import type { ExperienceKind } from '@/api/cv/cv.api'
import { moveItem, putAt, toggleItem } from './list'
import { MAX_FEATURED_CATEGORIES, OTHER_SKILLS } from './skills'
import { countOf } from './text'

/** Version as typed: what will be saved, with the differences of the master CV decided meanwhile. */
export interface VersionDraft {
  content: CvContent
  layout: CvLayout
  /** Identifiers of the differences taken or kept since the last save. */
  settled: string[]
}

/** Section of the editor: the heading holds the title and the summary, the training three sections of the CV. */
export type EditorSection =
  'heading' | 'skills' | 'aiExpertise' | 'experience' | 'training' | 'sectors' | 'interests'

/** Section that changes place; the heading always opens the CV. */
export type MovableSection = Exclude<EditorSection, 'heading'>

/** Labels of the sections of the editor. */
export const EDITOR_SECTION_LABELS: Record<EditorSection, string> = {
  heading: 'Titre et synthèse',
  skills: 'Compétences',
  aiExpertise: 'Expertise IA',
  experience: 'Expériences',
  training: 'Formations et langues',
  sectors: 'Secteurs',
  interests: 'Centres d’intérêt',
}

/** Name of a section inside a sentence. */
export const sectionInText = (section: EditorSection): string =>
  EDITOR_SECTION_LABELS[section].toLocaleLowerCase('fr').replace(/\bia\b/, 'IA')

/** Sections the CV draws as one block (two cards side by side): they move together. */
export const TRAINING_SECTIONS = ['education', 'certifications', 'languages'] as const

/** Sections of a CV in their default order: the ones a layout does not name are drawn after the others. */
const ALL_SECTIONS: readonly CvSectionId[] = [
  'summary',
  'skills',
  'aiExpertise',
  'experience',
  ...TRAINING_SECTIONS,
  'sectors',
  'interests',
]

/** Section of the editor that holds a section of the CV. */
export const editorSectionOf = (id: CvSectionId): EditorSection => {
  if (id === 'summary') return 'heading'
  return (TRAINING_SECTIONS as readonly CvSectionId[]).includes(id)
    ? 'training'
    : (id as MovableSection)
}

/** Sections of the CV behind a section of the editor. */
const partsOf = (section: MovableSection): readonly CvSectionId[] =>
  section === 'training' ? TRAINING_SECTIONS : [section]

/** Sections that change place, in the order of the CV. */
export const sectionOrder = (layout: Pick<CvLayout, 'order'>): MovableSection[] => {
  const found = new Set([...layout.order, ...ALL_SECTIONS].map(editorSectionOf))
  found.delete('heading')
  return [...found] as MovableSection[]
}

/** Whether at least a part of a section is shown. */
export const isSectionShown = (
  layout: Pick<CvLayout, 'hidden'>,
  section: MovableSection,
): boolean => partsOf(section).some((id) => !layout.hidden.includes(id))

/** Draft with some values of its layout replaced. */
export const withLayout = (draft: VersionDraft, layout: Partial<CvLayout>): VersionDraft => ({
  ...draft,
  layout: { ...draft.layout, ...layout },
})

/** Draft with some values of its content replaced. */
export const withContent = (draft: VersionDraft, content: Partial<CvContent>): VersionDraft => ({
  ...draft,
  content: { ...draft.content, ...content },
})

/** Draft with the section at `from` moved to the place `to`. */
export const withMovedSection = (draft: VersionDraft, from: number, to: number): VersionDraft => {
  const order = moveItem(sectionOrder(draft.layout), from, to - from)
  return withLayout(draft, { order: ['summary', ...order.flatMap(partsOf)] })
}

/** Draft with a whole section hidden when something of it is shown, shown otherwise. */
export const withToggledSection = (draft: VersionDraft, section: MovableSection): VersionDraft => {
  const parts = partsOf(section)
  const others = draft.layout.hidden.filter((id) => !parts.includes(id))
  return withLayout(draft, {
    hidden: isSectionShown(draft.layout, section) ? [...others, ...parts] : others,
  })
}

/** Draft with one section of the CV hidden or shown. */
export const withToggledPart = (draft: VersionDraft, id: CvSectionId): VersionDraft =>
  withLayout(draft, { hidden: toggleItem(draft.layout.hidden, id) })

/** Skills of one category, the ones shown apart from the hidden ones. */
export interface SkillCategory {
  category: string
  shown: CvSkill[]
  hidden: CvSkill[]
}

/** Skills of the version by category, in the order the CV draws them; a category with nothing shown goes by its first skill. */
export const skillBoard = (skills: readonly CvSkill[]): SkillCategory[] => {
  const groups = new Map<string, SkillCategory & { place: number }>()
  for (const [index, skill] of skills.entries()) {
    const category = skill.category ?? OTHER_SKILLS
    const group = groups.get(category) ?? { category, shown: [], hidden: [], place: index }
    if (skill.hidden) group.hidden.push(skill)
    else {
      if (group.shown.length === 0) group.place = index
      group.shown.push(skill)
    }
    groups.set(category, group)
  }
  return [...groups.values()]
    .sort((a, b) => a.place - b.place)
    .map(({ category, shown, hidden }) => ({ category, shown, hidden }))
}

/** Whether a category may be a tile at the top of the CV: it has a name of its own and shows a skill. */
export const canBeTile = ({ category, shown }: SkillCategory): boolean =>
  category !== OTHER_SKILLS && shown.length > 0

/** Draft whose skills follow the board, its tiles in the same order and only for categories that may be one. */
const withBoard = (
  draft: VersionDraft,
  board: SkillCategory[],
  tiles: readonly string[] = draft.layout.featured_categories,
): VersionDraft => ({
  ...draft,
  content: {
    ...draft.content,
    skills: board.flatMap(({ shown, hidden }) => [...shown, ...hidden]),
  },
  layout: {
    ...draft.layout,
    featured_categories: board
      .filter((group) => canBeTile(group) && tiles.includes(group.category))
      .map(({ category }) => category),
  },
})

/** Draft with a category of the board changed. */
const withCategory = (
  draft: VersionDraft,
  category: string,
  change: (group: SkillCategory) => SkillCategory,
): VersionDraft =>
  withBoard(
    draft,
    skillBoard(draft.content.skills).map((group) =>
      group.category === category ? change(group) : group,
    ),
  )

/** Draft with a skill hidden, or shown after the others of its category. */
export const withToggledSkill = (draft: VersionDraft, skill: CvSkill): VersionDraft =>
  withCategory(draft, skill.category ?? OTHER_SKILLS, ({ category, shown, hidden }) => {
    const toggled = { ...skill, hidden: !skill.hidden }
    return {
      category,
      shown: shown.filter(({ name }) => name !== skill.name).concat(toggled.hidden ? [] : toggled),
      hidden: hidden
        .filter(({ name }) => name !== skill.name)
        .concat(toggled.hidden ? toggled : []),
    }
  })

/** Draft with a skill shown moved in its category. */
export const withMovedSkill = (
  draft: VersionDraft,
  category: string,
  from: number,
  to: number,
): VersionDraft =>
  withCategory(draft, category, (group) => ({
    ...group,
    shown: moveItem(group.shown, from, to - from),
  }))

/** Draft with a category moved among the others. */
export const withMovedGroup = (draft: VersionDraft, from: number, to: number): VersionDraft =>
  withBoard(draft, moveItem(skillBoard(draft.content.skills), from, to - from))

/** Draft with a category put at the top of the CV, or taken from there; unchanged past the limit of tiles. */
export const withToggledTile = (draft: VersionDraft, category: string): VersionDraft => {
  const tiles = toggleItem(draft.layout.featured_categories, category)
  const next = withBoard(draft, skillBoard(draft.content.skills), tiles)
  return next.layout.featured_categories.length > MAX_FEATURED_CATEGORIES ? draft : next
}

/** Experience of a version with its position in it. */
export interface PlacedExperience {
  experience: CvExperience
  index: number
}

/** Experiences of a kind, in the order of the CV. */
export const experiencesOf = (
  experiences: readonly CvExperience[],
  kind: ExperienceKind,
): PlacedExperience[] =>
  experiences
    .map((experience, index) => ({ experience, index }))
    .filter(({ experience }) => experience.kind === kind)

/** Draft with an experience moved among those of its kind, the others keeping their place. */
export const withMovedExperience = (
  draft: VersionDraft,
  kind: ExperienceKind,
  from: number,
  to: number,
): VersionDraft => {
  const placed = experiencesOf(draft.content.experiences, kind)
  const moved = moveItem(placed, from, to - from)
  const experiences = [...draft.content.experiences]
  for (const [rank, { index }] of placed.entries()) experiences[index] = moved[rank]!.experience
  return withContent(draft, { experiences })
}

/** Draft with some values of an experience replaced. */
export const withExperience = (
  draft: VersionDraft,
  index: number,
  values: Partial<CvExperience>,
): VersionDraft => {
  const { experiences } = draft.content
  const experience = experiences[index]
  return experience
    ? withContent(draft, { experiences: putAt(experiences, { ...experience, ...values }, index) })
    : draft
}

/** Whether a section made of a text, or of the sectors, holds something. */
const isFilled = (
  content: CvContent,
  section: Exclude<MovableSection, 'skills' | 'experience' | 'training'>,
): boolean => {
  if (section === 'sectors') return content.sectors.length > 0
  return (section === 'interests' ? content.interests : content.ai_expertise).trim() !== ''
}

/** Number of entries of a section, the ones shown out of all when they are hidden one by one; empty for a text. */
export const sectionCount = (content: CvContent, section: MovableSection): string => {
  /** Entries shown out of all of them. */
  const shownOf = (entries: readonly { hidden?: boolean }[]) =>
    `${entries.filter(({ hidden }) => !hidden).length} sur ${entries.length}`
  switch (section) {
    case 'skills':
      return shownOf(content.skills)
    case 'experience':
      return shownOf(content.experiences)
    case 'training':
      return countOf(
        TRAINING_SECTIONS.reduce((total, id) => total + content[id].length, 0),
        'élément',
        'éléments',
      )
    default:
      return isFilled(content, section) ? '' : 'Vide'
  }
}

/** Whether the CV draws a section: it is shown and holds something to show. */
const isDrawn = ({ content, layout }: VersionDraft, section: MovableSection): boolean => {
  if (!isSectionShown(layout, section)) return false
  switch (section) {
    case 'skills':
      return content.skills.some(({ hidden }) => !hidden)
    case 'experience':
      return content.experiences.some(({ hidden }) => !hidden)
    case 'training':
      return TRAINING_SECTIONS.some((id) => !layout.hidden.includes(id) && content[id].length > 0)
    default:
      return isFilled(content, section)
  }
}

/** Sections the client will read, in the order of the CV. */
export const drawnSections = (draft: VersionDraft): MovableSection[] =>
  sectionOrder(draft.layout).filter((section) => isDrawn(draft, section))

/** Keys of the experiences, the same when they move or are rewritten; the rank tells two alike apart. */
export const experienceKeys = (experiences: readonly CvExperience[]): string[] => {
  const seen = new Map<string, number>()
  return experiences.map(({ kind, company, title, start_date }) => {
    const name = [kind, company, title, start_date].join('|')
    const rank = seen.get(name) ?? 0
    seen.set(name, rank + 1)
    return `${name}|${rank}`
  })
}
