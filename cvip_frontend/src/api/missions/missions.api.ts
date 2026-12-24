/** Mission calls: the missions of a project as the commercial sets them, and those of the signed-in consultant. */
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
  team_context: string | null
  achievements: string
  skills: string[]
  /** Whether the consultant has filled in what they did and with which skills. */
  described: boolean
}

/** Mission as its consultant sees it, with the project it belongs to. */
export interface OwnMission extends Mission {
  project_name: string
  project_description: string
  project_skills: string[]
  client_name: string
  sector_name: string | null
  /** Business owner of the client. */
  owner_name: string
  created_by_name: string
  created_at: string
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

/** What a consultant fills in about their mission. */
export interface Contribution {
  team_context: string | null
  achievements: string
  skills: string[]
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

/** Missions of the signed-in consultant, the latest first. */
export const listMyMissions = (): Promise<OwnMission[]> => request('/missions/mine')

/** One of the missions of the signed-in consultant. */
export const getMyMission = (id: string): Promise<OwnMission> => request(`/missions/${id}`)

/** Saves what the signed-in consultant fills in about their mission. */
export const saveContribution = (id: string, values: Contribution): Promise<OwnMission> =>
  request(`/missions/${id}/contribution`, { method: 'PATCH', body: JSON.stringify(values) })
