/** Experiences of the master CV as « Parcours » arranges them: order, completeness and identity on screen. */
import { CONTRACT_LABELS } from '@/api/cv/cv.api'
import type { CvExperience, CvMission, ExperienceKind } from '@/api/cv/cv.api'
import { moveItem } from '@/services/list'

/** Experience with the key that stays its own while it is changed. */
export interface KeyedExperience {
  key: string
  experience: CvExperience
}

/** Experience not typed yet. */
export const newExperience = (kind: ExperienceKind): CvExperience => ({
  kind,
  company: '',
  title: '',
  start_date: '',
  end_date: null,
  description: '',
  skills: [],
})

/** Mission the consultant adds, nothing being known of it yet. */
export const NO_MISSION: CvMission = {
  id: null,
  linked: false,
  client_id: null,
  client_name: '',
  project_name: null,
  team_context: null,
  owner_name: null,
  kept_apart_from: [],
  twin_id: null,
}

/** Real client of a mission, or employer of a previous experience, as the consultant knows it. */
export const clientName = ({ mission, company }: CvExperience): string =>
  mission?.client_id ? mission.client_name : company

/** What names an experience on the CV: its company, or its job when the client must not be mentioned. */
export const experienceLabel = ({ company, title }: CvExperience): string => company || title

/** Words of the terms of a previous experience, as they follow its dates; none for any other. */
export const contractWords = (contract: CvExperience['contract']): string =>
  contract ? `, ${CONTRACT_LABELS[contract].toLowerCase()}` : ''

/** Job and employer of an experience, as its card names it. */
export const experienceName = (experience: CvExperience): string =>
  [experience.title, clientName(experience)].filter(Boolean).join(', ') || 'Nouvelle expérience'

/** Whether nothing was typed: removing it loses nothing. */
export const isBlank = (experience: CvExperience): boolean =>
  !experience.title &&
  !clientName(experience) &&
  !experience.start_date &&
  !experience.end_date &&
  !experience.description &&
  experience.skills.length === 0

/** Whether the CV lacks something the reader expects: a text, or the end of a previous experience. */
export const isIncomplete = (experience: CvExperience): boolean =>
  !experience.description.trim() || (experience.kind === 'previous' && !experience.end_date)

/**
 * Previous experiences of `experiences` already stored without an end date, which the server accepts so. Two of the
 * employer, job and start are enough to know one, so that correcting the third does not ask for an end.
 */
export const storedOpen = (
  experiences: readonly CvExperience[],
  stored: readonly CvExperience[],
): Set<CvExperience> => {
  /** Whether it is a previous experience without an end. */
  const open = (e: CvExperience) => e.kind === 'previous' && !e.end_date
  /** How many of the three two experiences share. */
  const shared = (a: CvExperience, b: CvExperience) =>
    Number(a.company === b.company) +
    Number(a.title === b.title) +
    Number(a.start_date === b.start_date)
  const left = new Set(stored.filter(open))
  const found = new Set<CvExperience>()
  // The closest first, and each once: a second stint does not pass for the one stored.
  for (const enough of [3, 2]) {
    for (const experience of experiences.filter((e) => open(e) && !found.has(e))) {
      const match = [...left].find((other) => shared(other, experience) >= enough)
      if (!match) continue
      left.delete(match)
      found.add(experience)
    }
  }
  return found
}

/** Experiences with `ordered` put in the places of those of its kind. */
const inPlacesOf = (
  experiences: readonly CvExperience[],
  kind: ExperienceKind,
  ordered: CvExperience[],
): CvExperience[] => {
  let rank = 0
  return experiences.map((experience) => (experience.kind === kind ? ordered[rank++]! : experience))
}

/** Experiences with one moved among those of its kind, the others keeping their place. */
export const moveWithinKind = (
  experiences: readonly CvExperience[],
  kind: ExperienceKind,
  from: number,
  to: number,
): CvExperience[] => {
  const ofKind = experiences.filter((experience) => experience.kind === kind)
  return inPlacesOf(experiences, kind, moveItem(ofKind, from, to - from))
}

/** Usual order of a career: the mission still running first, then the latest start; an entry without a start stays first. */
const byDate = (a: CvExperience, b: CvExperience): number => {
  /** Whether the experience is a mission still running. */
  const running = (e: CvExperience) => Number(e.kind === 'mission' && !e.end_date)
  return running(b) - running(a) || (b.start_date || '9999').localeCompare(a.start_date || '9999')
}

/** Experiences with a dated one added at its place among those of its kind. */
export const withExperience = (
  experiences: readonly CvExperience[],
  added: CvExperience,
): CvExperience[] => {
  const next = experiences.findIndex((e) => e.kind === added.kind && byDate(added, e) < 0)
  const at = next === -1 ? experiences.length : next
  return [...experiences.slice(0, at), added, ...experiences.slice(at)]
}

/** Mission of a commercial and the one the consultant added that seems to be the same. */
export interface MissionPair {
  linked: CvExperience
  own: CvExperience
}

/** Missions that seem to be twice on the CV. */
export const missionPairs = (experiences: readonly CvExperience[]): MissionPair[] =>
  experiences.flatMap((own) => {
    const twin = own.mission?.twin_id
    const linked = twin && experiences.find(({ mission }) => mission?.linked && mission.id === twin)
    return linked ? [{ linked, own }] : []
  })

/** Experience with some values of its mission changed. */
const withMission = (experience: CvExperience, values: Partial<CvMission>): CvExperience =>
  experience.mission ? { ...experience, mission: { ...experience.mission, ...values } } : experience

/** Experiences with one mission left of the two: that of the commercial, with what the consultant wrote on both. */
export const reunite = (
  experiences: readonly CvExperience[],
  { linked, own }: MissionPair,
): CvExperience[] => {
  const kept = {
    ...withMission(linked, {
      team_context: linked.mission?.team_context || (own.mission?.team_context ?? null),
    }),
    description: [...new Set([linked.description.trim(), own.description.trim()])]
      .filter(Boolean)
      .join('\n\n'),
    skills: [...new Set([...linked.skills, ...own.skills])],
  }
  return experiences.filter((e) => e !== own).map((e) => (e === linked ? kept : e))
}

/** Experiences with the two missions declared different. */
export const keepApart = (
  experiences: readonly CvExperience[],
  { linked, own }: MissionPair,
): CvExperience[] => {
  const id = linked.mission?.id
  if (!id) return [...experiences]
  const kept = [...(own.mission?.kept_apart_from ?? []), id]
  return experiences.map((e) =>
    e === own ? withMission(e, { kept_apart_from: kept, twin_id: null }) : e,
  )
}

/** Experiences of each kind put back in the order of their dates. */
export const sortByDate = (experiences: readonly CvExperience[]): CvExperience[] =>
  (['mission', 'previous'] as const).reduce<CvExperience[]>(
    (sorted, kind) => inPlacesOf(sorted, kind, sorted.filter((e) => e.kind === kind).sort(byDate)),
    [...experiences],
  )

/** Whether each kind is already in the order of its dates. */
export const isSortedByDate = (experiences: readonly CvExperience[]): boolean =>
  sortByDate(experiences).every((experience, index) => experience === experiences[index])

/**
 * Keys for `experiences`, taken from those of the `previous` list: the same object, then the same content, then the
 * same mission, then the same employer and start, then the same place. An experience typed, moved or read again keeps its own.
 */
export const keepKeys = (
  previous: readonly KeyedExperience[],
  experiences: readonly CvExperience[],
  newKey: () => string,
): KeyedExperience[] => {
  const free = new Set(previous)
  const found: (string | null)[] = experiences.map(() => null)
  const sameList = previous.length === experiences.length
  /** Gives each experience still without a key the first free one that matches. */
  const take = (matches: (old: KeyedExperience, e: CvExperience, index: number) => boolean) =>
    experiences.forEach((experience, index) => {
      if (found[index]) return
      const old = [...free].find((candidate) => matches(candidate, experience, index))
      if (!old) return
      free.delete(old)
      found[index] = old.key
    })
  take((old, e) => old.experience === e)
  take((old, e) => JSON.stringify(old.experience) === JSON.stringify(e))
  take(({ experience }, e) => !!e.mission?.id && experience.mission?.id === e.mission.id)
  take(
    ({ experience }, e) =>
      experience.kind === e.kind &&
      experience.company === e.company &&
      experience.start_date === e.start_date,
  )
  // By place only when nothing was added or removed: a new entry is not the one it pushed down.
  take((old, _e, index) => sameList && previous.indexOf(old) === index)
  return experiences.map((experience, index) => ({
    key: found[index] ?? newKey(),
    experience,
  }))
}
