/** Missions among the experiences of a master CV: their place, and those the consultant added that a commercial entered too. */
import type { CvExperience } from 'cvip_cv_render/document'

/** Mission for XPEHO behind an experience of the master CV; kept apart from the content of the CV, which may not name the client. */
export interface CvMission {
  /** Identifier of the mission, or of the experience the consultant added. */
  id: string
  /** Whether a commercial entered it: its job title, client and dates then come from its sheet. */
  linked: boolean
  /** `null` for a client the consultant named freely. */
  clientId: string | null
  clientName: string
  projectName: string | null
  teamContext: string | null
  /** Commercial to ask for a correction of a linked mission. */
  ownerName: string | null
  /** Linked missions the consultant declared different from this one. */
  keptApartFrom: string[]
  /** Linked mission that seems to be the same one. */
  twinId: string | null
}

/** Mission entered by a commercial that has not started: not on the CV yet. */
export interface UpcomingMission {
  clientName: string
  projectName: string
  role: string
  startOn: string
}

/** What is saved of the mission of an experience. */
export interface CvMissionInput {
  /** `null` for a mission the consultant is adding. */
  id: string | null
  linked: boolean
  clientId: string | null
  projectName: string | null
  teamContext: string | null
  keptApartFrom: string[]
}

/** Experience read for a master CV, with its chosen place if it has one. */
export interface CvEntry {
  position: number | null
  experience: CvExperience
  mission: CvMission | null
}

/** Usual order of a career: what is running first, then the latest start. */
const byDate = (a: CvExperience, b: CvExperience): number =>
  Number(b.endDate === null) - Number(a.endDate === null) || b.startDate.localeCompare(a.startDate)

/** Entries in their chosen order, those without a place put by date among the ones of their kind. */
export const arrangeEntries = (entries: CvEntry[]): CvEntry[] => {
  const placed = entries
    .filter((entry) => entry.position !== null)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  for (const entry of entries.filter(({ position }) => position === null)) {
    const next = placed.findIndex(
      ({ experience }) =>
        experience.kind === entry.experience.kind && byDate(entry.experience, experience) < 0,
    )
    placed.splice(next < 0 ? placed.length : next, 0, entry)
  }
  return placed
}

/** Client and dates of a mission, as two missions compare. */
export interface MissionTrace {
  id: string
  clientId: string | null
  /** Names the client may have been typed with. */
  clientNames: string[]
  startDate: string
  endDate: string | null
}

/** Name of a client as two people may type it: case, accents and surrounding spaces ignored. */
const foldName = (name: string): string =>
  name.trim().normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase()

/** Linked mission for the same client over the same period as one the consultant added, unless they were declared different. */
export const findTwin = (
  own: MissionTrace & { keptApartFrom: string[] },
  linked: MissionTrace[],
): string | null => {
  const names = new Set(own.clientNames.map(foldName))
  const twin = linked.find((mission) => {
    if (own.keptApartFrom.includes(mission.id)) return false
    const sameClient =
      own.clientId === null
        ? mission.clientNames.some((name) => names.has(foldName(name)))
        : own.clientId === mission.clientId
    return (
      sameClient &&
      own.startDate <= (mission.endDate ?? own.startDate) &&
      mission.startDate <= (own.endDate ?? mission.startDate)
    )
  })
  return twin?.id ?? null
}
