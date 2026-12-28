/** Project calls: list, sheet, creation, edition and deletion of the projects of the clients. */
import { withQuery } from '@/utils/query-string'
import { request } from '../core/http-client'
import { readAllPages } from '../core/pages'
import type { Page } from '../core/pages'
import type { Mission } from '../missions/missions.api'

/** State of a project or a mission today, computed by the server from its dates. */
export type PeriodStatus = 'upcoming' | 'ongoing' | 'ended'

/** Project as a row of the list. */
export interface ProjectSummary {
  id: string
  name: string
  client_id: string
  client_name: string
  /** Dates are `YYYY-MM-DD`. */
  start_on: string
  end_on: string | null
  status: PeriodStatus
  /** Number of different consultants with a mission on the project. */
  consultant_count: number
  /** Those consultants, by name. */
  consultants: { id: string; name: string }[]
  /** Names of the skills of its technical context. */
  skills: string[]
}

/** Project sheet with its missions. */
export interface Project extends ProjectSummary {
  description: string
  /** How the CVs may name the project, following the citation rule of its client. */
  cv_label: string
  sector_name: string | null
  /** Business owner of the client. */
  owner_name: string
  created_at: string
  missions: Mission[]
}

/** Values of a project that can change. */
export interface ProjectValues {
  name: string
  description: string
  start_on: string
  end_on: string | null
  skills: string[]
}

/** Values of a new project. */
export interface NewProject extends ProjectValues {
  client_id: string
}

/** Criteria of the project list. */
export interface ProjectFilters {
  q?: string
  client_id?: string
  skill_id?: string
  status?: PeriodStatus
  /** Only the projects of the clients the signed-in user follows. */
  mine?: boolean
  /** Projects to skip, to read the page after those already loaded. */
  offset?: number
  /** Projects per page, 200 at most. */
  limit?: number
}

/** One page of the project list, with the number of projects matching the filters. */
export type ProjectPage = Page<ProjectSummary>

/** Skill that can filter the list. */
export interface SkillOption {
  id: string
  name: string
}

/** A page of the projects matching the filters, the latest first. */
export function listProjects(filters: ProjectFilters = {}): Promise<ProjectPage> {
  return request(withQuery('/projects', filters))
}

/** Every project, the latest first, read page after page. */
export const listAllProjects = (): Promise<ProjectSummary[]> => readAllPages(listProjects)

/** Skills in the technical context of at least one project. */
export const listProjectSkills = (): Promise<SkillOption[]> => request('/projects/skills')

/** Sheet of a project. */
export const getProject = (id: string): Promise<Project> => request(`/projects/${id}`)

/** Creates a project. */
export const createProject = (values: NewProject): Promise<Project> =>
  request('/projects', { method: 'POST', body: JSON.stringify(values) })

/** Changes some fields of a project. */
export const updateProject = (id: string, values: Partial<ProjectValues>): Promise<Project> =>
  request(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(values) })

/** Deletes a project that has no mission. */
export const deleteProject = (id: string): Promise<void> =>
  request(`/projects/${id}`, { method: 'DELETE' })
