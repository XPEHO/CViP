/** Wording of the periods and states of the projects and missions. */
import type { Mission } from '@/api/missions/missions.api'
import type { PeriodStatus } from '@/api/projects/projects.api'
import { formatDate, formatMonth } from '@/utils/date'

/** Labels of the states of a project or a mission, in the order of the choice lists. */
export const PERIOD_STATUS_LABELS: Record<PeriodStatus, string> = {
  upcoming: 'À venir',
  ongoing: 'En cours',
  ended: 'Terminé',
}

/** Period in French, open when it has no end. */
export const periodText = (start: string, end: string | null): string =>
  end ? `Du ${formatDate(start)} au ${formatDate(end)}` : `À partir du ${formatDate(start)}`

/** Dates of a project, in a few words. */
export const rangeText = (start: string, end: string | null): string =>
  `${formatDate(start)} – ${end ? formatDate(end) : 'sans date de fin'}`

/** Months of a mission, as the sheet of its project lists them; its actual end takes over from the planned one. */
export const missionMonthsText = (
  mission: Pick<Mission, 'start_on' | 'planned_end_on' | 'actual_end_on' | 'status'>,
): string => {
  const end = mission.actual_end_on ?? mission.planned_end_on
  const start = formatMonth(mission.start_on)
  if (end) return `${start} à ${formatMonth(end)}`
  return mission.status === 'upcoming' ? `à partir de ${start}` : `${start} à aujourd’hui`
}

/** Period of an experience, by month as on the CV. */
export const monthPeriodText = (start: string, end: string | null): string =>
  `${formatMonth(start)} – ${end ? formatMonth(end) : 'En cours'}`

/** Period of a mission: its actual end takes over from the planned one. */
export const missionPeriodText = (
  mission: Pick<Mission, 'start_on' | 'planned_end_on' | 'actual_end_on'>,
): string => periodText(mission.start_on, mission.actual_end_on ?? mission.planned_end_on)
