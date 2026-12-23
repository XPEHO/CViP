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

/** Period of an experience, by month as on the CV. */
export const monthPeriodText = (start: string, end: string | null): string =>
  `${formatMonth(start)} – ${end ? formatMonth(end) : 'En cours'}`

/** Period of a mission: its actual end takes over from the planned one. */
export const missionPeriodText = (
  mission: Pick<Mission, 'start_on' | 'planned_end_on' | 'actual_end_on'>,
): string => periodText(mission.start_on, mission.actual_end_on ?? mission.planned_end_on)
