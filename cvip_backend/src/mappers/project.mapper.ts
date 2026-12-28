/** Reading of the project and mission bodies and queries, and their JSON form. */
import type { Request } from 'express'
import { PERIOD_STATUSES } from '../entities/Project.ts'
import type { DeclaredMissionValues } from '../repositories/declared-mission.repository.ts'
import type {
  MissionOverview,
  MissionValues,
  MissionValuesChange,
} from '../repositories/mission.repository.ts'
import { projectCvLabel } from '../services/cv-citation.ts'
import type {
  ProjectChange,
  ProjectInput,
  ProjectListRequest,
  ProjectSheet,
} from '../services/project.service.ts'
import { validationError } from '../utils/api-error.ts'
import {
  parseDate,
  parseEnum,
  parseInteger,
  parseList,
  parseMarkdown,
  parseName,
  parseQueryBoolean,
  parseQueryString,
  parseQueryUuid,
  parseOptionalUuid,
  parseUuid,
} from '../utils/validation.ts'
import type { FieldSpecs } from '../utils/validation.ts'
import { getBody, getPageQuery, toResponse } from './http.mapper.ts'

/** Longest values accepted, mirrored by the `CHECK` constraints of the tables. */
export const PROJECT_LIMITS = { name: 200, role: 150, skills: 50, skill: 100 }

/** Required date: `null` is refused. */
const parseRequiredDate = (value: unknown, key: string): string => {
  const date = parseDate(value, key)
  if (!date) throw validationError(`${key} est obligatoire`)
  return date
}

/** Names of skills, at most `PROJECT_LIMITS.skills`. */
const parseSkills = (value: unknown, key: string): string[] =>
  parseList(value, key, PROJECT_LIMITS.skills).map((name, i) =>
    parseName(name, `${key}[${i}]`, PROJECT_LIMITS.skill),
  )

/** Whole percentage between 1 and 100. */
const parseOccupancy = (value: unknown, key: string): number => parseInteger(value, key, 1, 100)

/** Fields of a project that can change after its creation. */
const PROJECT_FIELDS: FieldSpecs = {
  name: { type: 'name', required: true, max: PROJECT_LIMITS.name },
  description: { type: 'custom', parse: parseMarkdown },
  start_on: { type: 'custom', required: true, parse: parseRequiredDate },
  end_on: { type: 'custom', parse: parseDate },
  skills: { type: 'custom', parse: parseSkills },
}

/** Fields of a mission the commercial can change after its creation. */
const MISSION_FIELDS: FieldSpecs = {
  role: { type: 'name', required: true, max: PROJECT_LIMITS.role },
  occupancy: { type: 'custom', parse: parseOccupancy },
  start_on: { type: 'custom', required: true, parse: parseRequiredDate },
  planned_end_on: { type: 'custom', parse: parseDate },
  actual_end_on: { type: 'custom', parse: parseDate },
}

/** Body of a project creation: `client_id`, `name` and `start_on` are required. */
export const getProjectInput = (req: Request): ProjectInput =>
  ({
    description: '',
    endOn: null,
    skills: [],
    ...getBody(req, {
      client_id: { type: 'custom', required: true, parse: parseUuid },
      ...PROJECT_FIELDS,
    }),
  }) as unknown as ProjectInput

/** Body of a project update: the fields present, at least one; the client cannot change. */
export const getProjectChange = (req: Request): ProjectChange =>
  getBody(req, PROJECT_FIELDS, { partial: true }) as ProjectChange

/** Body of a mission creation: `consultant_id`, `role` and `start_on` are required; full time by default. */
export const getMissionInput = (req: Request): MissionValues =>
  ({
    occupancy: 100,
    plannedEndOn: null,
    actualEndOn: null,
    ...getBody(req, {
      consultant_id: { type: 'custom', required: true, parse: parseUuid },
      ...MISSION_FIELDS,
    }),
  }) as unknown as MissionValues

/** Body of a mission update by the commercial: the fields present, at least one. */
export const getMissionChange = (req: Request): MissionValuesChange =>
  getBody(req, MISSION_FIELDS, { partial: true }) as MissionValuesChange

/** Body of a mission created from the one a consultant added: an existing project, or the name of a new one. */
export const getDeclaredMissionInput = (req: Request): DeclaredMissionValues => {
  const values = {
    projectId: null,
    projectName: null,
    occupancy: 100,
    plannedEndOn: null,
    ...getBody(req, {
      client_id: { type: 'custom', required: true, parse: parseOptionalUuid },
      project_id: { type: 'custom', parse: parseOptionalUuid },
      project_name: { type: 'text', max: PROJECT_LIMITS.name },
      role: MISSION_FIELDS.role,
      occupancy: MISSION_FIELDS.occupancy,
      start_on: MISSION_FIELDS.start_on,
      planned_end_on: MISSION_FIELDS.planned_end_on,
    }),
  } as unknown as DeclaredMissionValues
  if ((values.projectId === null) === (values.projectName === null)) {
    throw validationError('Choisissez un projet, ou donnez le nom du nouveau.')
  }
  return values
}

/** Body of a dismissal: `dismissed`. */
export const getDismissed = (req: Request): boolean =>
  getBody(req, { dismissed: { type: 'boolean', required: true } }).dismissed as boolean

/** JSON of the view of the missions. */
export const toMissionOverviewResponse = ({ consultants, missions }: MissionOverview) => ({
  consultants: consultants.map(toResponse),
  missions: missions.map(toResponse),
})

/** List criteria: `q`, `client_id`, `skill_id`, `status`, `mine`, `limit` and `offset`. */
export const getProjectFilter = (req: Request): ProjectListRequest => {
  const { query } = req
  return {
    q: parseQueryString(query.q, 'q')?.trim() || undefined,
    clientId: parseQueryUuid(query.client_id, 'client_id'),
    skillId: parseQueryUuid(query.skill_id, 'skill_id'),
    status:
      query.status === undefined ? undefined : parseEnum(query.status, 'status', PERIOD_STATUSES),
    mine: parseQueryBoolean(query.mine, 'mine'),
    ...getPageQuery(req),
  }
}

/** JSON of a project sheet: the project, its label on the CVs and its missions. */
export const toProjectResponse = ({ project, missions }: ProjectSheet) => {
  const { citationRule, anonymizedLabel, ...sheet } = project
  return {
    ...toResponse(sheet),
    cv_label: projectCvLabel({ ...sheet, citationRule, anonymizedLabel }),
    missions: missions.map(toResponse),
  }
}
