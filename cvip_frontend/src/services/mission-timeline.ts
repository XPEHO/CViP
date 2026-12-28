/** Missions that are not over, drawn on the months to come: who is on one, until when, and who has none. */
import type { CurrentMission, MissionOverview } from '@/api/missions/missions.api'
import { formatDate } from '@/utils/date'

/** Weeks before the end of a mission from which « Missions » and the home page announce it. */
export const ENDING_WEEKS = 8

/** Months the view shows, from the current one. */
export const TIMELINE_MONTHS = 8

/** Short names of the months, as the head of the view writes them. */
const MONTH_NAMES = [
  'Janv.',
  'Févr.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.',
]

/** `free`: no mission; `soon`: the end is near. */
export type BarTone = 'free' | 'soon' | 'running'

/** Bar of a row: a mission, or the time without one; its place is in percent of the months shown. */
export interface TimelineBar {
  key: string
  left: number
  width: number
  tone: BarTone
  text: string
  /** Dates and nearness of the end, which the drawing only shows. */
  detail: string
  /** Project the bar opens; none for a consultant without a mission. */
  projectId: string | null
}

/** Row of the view: a consultant and their missions, or a mission of a client. */
export interface TimelineRow {
  key: string
  consultantId: string
  consultant: string
  jobTitle: string | null
  /** Client of the mission, which heads the row; none when the row is that of a consultant. */
  client: string | null
  bars: TimelineBar[]
}

/** Date some weeks after another, both `YYYY-MM-DD`. */
export function weeksAfter(today: string, weeks: number): string {
  const date = new Date(`${today}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 7 * weeks)
  return date.toISOString().slice(0, 10)
}

/** Known end of a mission: the actual one takes over from the planned one. */
export const endOf = (mission: CurrentMission): string | null =>
  mission.actual_end_on ?? mission.planned_end_on

/** Whether the end of a mission comes by `limit`; one that has not started is only announced. */
const endsBy = (mission: CurrentMission, limit: string): boolean => {
  const end = endOf(mission)
  return end !== null && end <= limit
}

/** Whether a consultant has no running mission among theirs. */
export const isFree = (missions: CurrentMission[]): boolean =>
  missions.every(({ status }) => status === 'upcoming')

/** Head of the view: the years, then the months. */
export function timelineMonths(today: string): { years: string; months: string[] } {
  const [year = 0, month = 1] = today.split('-').map(Number)
  const last = month - 1 + TIMELINE_MONTHS - 1
  const lastYear = year + Math.floor(last / 12)
  return {
    years: lastYear === year ? String(year) : `${year} à ${lastYear}`,
    months: Array.from(
      { length: TIMELINE_MONTHS },
      (_, index) => MONTH_NAMES[(month - 1 + index) % 12]!,
    ),
  }
}

/** Place of a day in the months shown, in percent; the `end` of a day is that of its evening. */
function placeOf(date: string, today: string, end = false): number {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  const [firstYear = 0, firstMonth = 1] = today.split('-').map(Number)
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const months = (year - firstYear) * 12 + month - firstMonth + (end ? day : day - 1) / days
  return Math.min(100, Math.max(0, (months / TIMELINE_MONTHS) * 100))
}

/** Days of a mission and how near its end is, in words. */
function detailOf(mission: CurrentMission, today: string, soon: boolean): string {
  const end = endOf(mission)
  if (!end) return `depuis le ${formatDate(mission.start_on)}, sans date de fin`
  const period = `du ${formatDate(mission.start_on)} au ${formatDate(end)}`
  if (end < today) return `${period}, fin prévue dépassée`
  return soon ? `${period}, se termine bientôt` : period
}

/** Bar of a mission. */
function missionBar(mission: CurrentMission, today: string, limit: string): TimelineBar {
  const end = endOf(mission)
  const soon = endsBy(mission, limit)
  const left = placeOf(mission.start_on, today)
  // A mission past its planned end still runs: its bar goes on to today.
  const lastDay = end && end < today ? today : end
  const right = lastDay ? placeOf(lastDay, today, true) : 100
  return {
    key: mission.id,
    left,
    width: right - left,
    tone: soon ? 'soon' : 'running',
    text: `${mission.project_name}, ${mission.client_name}`,
    detail: detailOf(mission, today, soon),
    projectId: mission.project_id,
  }
}

/** Bar of the time a consultant has no mission, until their next one. */
function freeBar(next: CurrentMission | undefined, today: string): TimelineBar {
  return {
    key: 'free',
    left: 0,
    width: next ? placeOf(next.start_on, today) : 100,
    tone: 'free',
    text: 'Disponible, sans mission',
    detail: next ? `jusqu’au ${formatDate(next.start_on)}` : '',
    projectId: null,
  }
}

/** Day a consultant is free: now without a running mission, `null` while one of them has no end. */
export function freeFrom(missions: CurrentMission[], today: string): string | null {
  if (isFree(missions)) return today
  const ends = missions.map(endOf)
  return ends.includes(null)
    ? null
    : (ends as string[]).toSorted((a, b) => a.localeCompare(b)).at(-1)!
}

/** Missions of each consultant. */
export const byConsultant = ({ consultants, missions }: MissionOverview) =>
  consultants.map((consultant) => ({
    consultant,
    missions: missions.filter(({ consultant_id }) => consultant_id === consultant.id),
  }))

/** One row per consultant, the first to be free first. */
export function consultantRows(
  overview: MissionOverview,
  today: string,
  limit: string,
): TimelineRow[] {
  return byConsultant(overview)
    .map((entry) => ({ ...entry, free: freeFrom(entry.missions, today) ?? '9999' }))
    .toSorted((a, b) => a.free.localeCompare(b.free))
    .map(({ consultant, missions }) => ({
      key: consultant.id,
      consultantId: consultant.id,
      consultant: consultant.name,
      jobTitle: consultant.job_title,
      client: null,
      bars: [
        ...(isFree(missions) ? [freeBar(missions[0], today)] : []),
        ...missions.map((mission) => missionBar(mission, today, limit)),
      ],
    }))
}

/** One row per mission, by client. */
export function clientRows(overview: MissionOverview, today: string, limit: string): TimelineRow[] {
  const names = new Map(overview.consultants.map(({ id, name }) => [id, name]))
  return overview.missions
    .toSorted(
      (a, b) =>
        a.client_name.localeCompare(b.client_name, 'fr') ||
        a.project_name.localeCompare(b.project_name, 'fr'),
    )
    .map((mission) => ({
      key: mission.id,
      consultantId: mission.consultant_id,
      consultant: names.get(mission.consultant_id) ?? '',
      jobTitle: null,
      client: mission.client_name,
      bars: [missionBar(mission, today, limit)],
    }))
}

/** How many consultants have no running mission, and how many missions end by `limit`. */
export const timelineCounts = (overview: MissionOverview, limit: string) => ({
  free: byConsultant(overview).filter(({ missions }) => isFree(missions)).length,
  ending: overview.missions.filter((mission) => endsBy(mission, limit)).length,
})

/** Availability of each consultant, as the window of a new mission tells it. */
export const availabilityOf = (
  overview: MissionOverview,
  today: string,
): { id: string; name: string; free: boolean; availability: string }[] =>
  byConsultant(overview).map(({ consultant: { id, name }, missions }) => {
    if (isFree(missions)) return { id, name, free: true, availability: 'Disponible' }
    const date = freeFrom(missions, today)
    let availability = 'En mission, sans date de fin'
    if (date) {
      availability =
        date < today ? 'En mission, fin prévue dépassée' : `Libre le ${formatDate(date)}`
    }
    return { id, name, free: false, availability }
  })
