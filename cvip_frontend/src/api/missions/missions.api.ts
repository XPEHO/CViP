/** Mission calls: the missions of a project, those that are not over, and those the consultants added to their CV. */
import { request } from '../core/http-client'
import type { PeriodStatus, Project } from '../projects/projects.api'

/** Mission of a consultant on a project. */
export interface Mission {
  id: string
  project_id: string
  consultant_id: string
  consultant_name: string
  /** Job title written on the consultant's master CV. */
  consultant_job_title: string | null
  role: string
  /** Share of the working time, in percent. */
  occupancy: number
  /** Dates are `YYYY-MM-DD`. */
  start_on: string
  planned_end_on: string | null
  actual_end_on: string | null
  status: PeriodStatus
  /** Whether the consultant has filled in what they did and with which skills. */
  described: boolean
}

/** Values of a mission the commercial can change. */
export interface MissionValues {
  role: string
  occupancy: number
  start_on: string
  planned_end_on: string | null
  actual_end_on: string | null
}

/** Values of a new mission. */
export interface NewMission extends MissionValues {
  consultant_id: string
}

/** Mission that is not over, as the view of the missions shows it. */
export interface CurrentMission {
  id: string
  consultant_id: string
  project_id: string
  project_name: string
  client_id: string
  client_name: string
  role: string
  start_on: string
  planned_end_on: string | null
  actual_end_on: string | null
  status: PeriodStatus
}

/** Active consultant of the view of the missions. */
export interface MissionConsultant {
  id: string
  name: string
  job_title: string | null
}

/** Active consultants by name, and their missions that are not over. */
export interface MissionOverview {
  consultants: MissionConsultant[]
  missions: CurrentMission[]
}

/** Running mission a consultant added to their CV, that no commercial entered. */
export interface DeclaredMission {
  id: string
  consultant_id: string
  consultant_name: string
  /** `null` when the consultant wrote the name of the client. */
  client_id: string | null
  client_name: string
  project_name: string | null
  role: string
  start_on: string
}

/** Values of the mission created from the one a consultant added. */
export interface DeclaredMissionValues {
  /** `null` to create a client of the name the consultant wrote. */
  client_id: string | null
  /** `null` to create the project `project_name`. */
  project_id: string | null
  project_name: string | null
  role: string
  occupancy: number
  start_on: string
  planned_end_on: string | null
}

/** Puts a consultant on a project; returns the sheet of the project. */
export const createMission = (projectId: string, values: NewMission): Promise<Project> =>
  request(`/projects/${projectId}/missions`, { method: 'POST', body: JSON.stringify(values) })

/** Changes a mission; returns the sheet of its project. */
export const updateMission = (id: string, values: Partial<MissionValues>): Promise<Project> =>
  request(`/missions/${id}`, { method: 'PATCH', body: JSON.stringify(values) })

/** Deletes a mission; returns the sheet of its project. */
export const deleteMission = (id: string): Promise<Project> =>
  request(`/missions/${id}`, { method: 'DELETE' })

/** Active consultants and their missions that are not over. */
export const getMissionOverview = (): Promise<MissionOverview> => request('/missions')

/** Running missions added by the consultants, to create or to dismiss. */
export const listDeclaredMissions = (): Promise<DeclaredMission[]> => request('/missions/declared')

/** Leaves on the CV only a mission added by a consultant, or offers it again. */
export const dismissDeclaredMission = (id: string, dismissed: boolean): Promise<void> =>
  request(`/missions/declared/${id}`, { method: 'PATCH', body: JSON.stringify({ dismissed }) })

/** Creates the mission a consultant added, in its place on their CV; returns the sheet of its project. */
export const createDeclaredMission = (
  id: string,
  values: DeclaredMissionValues,
): Promise<Project> =>
  request(`/missions/declared/${id}/mission`, { method: 'POST', body: JSON.stringify(values) })
