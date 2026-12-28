/** Business rules of the missions: the commercial sets who, what role and when; the consultant writes the rest on their CV. */
import type {
  MissionOverview,
  MissionRepository,
  MissionValues,
  MissionValuesChange,
} from '../repositories/mission.repository.ts'
import { assertCan } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import { assertPeriod } from './period.ts'
import { MissionNotFoundError } from './project.errors.ts'
import type { ProjectService, ProjectSheet } from './project.service.ts'

/** Mission use cases: the writes need `manageProjects`, the view `readMissions`. */
export interface MissionService {
  /** Active consultants and their missions that are not over. */
  overview: (actor: AuthUser) => Promise<MissionOverview>
  /** Puts a consultant on a project; returns the sheet of the project. */
  create: (actor: AuthUser, projectId: string, input: MissionValues) => Promise<ProjectSheet>
  /** Changes the role, the share of time or the dates; returns the sheet of the project. */
  update: (actor: AuthUser, id: string, change: MissionValuesChange) => Promise<ProjectSheet>
  /** Deletes a mission with what the consultant filled in; returns the sheet of the project. */
  remove: (actor: AuthUser, id: string) => Promise<ProjectSheet>
}

/** Creates the mission service on its repository and the project sheets. */
export const createMissionService = (
  missions: MissionRepository,
  projects: Pick<ProjectService, 'get'>,
): MissionService => {
  /** Mission as stored, or `MissionNotFoundError`. */
  const load = async (id: string) => {
    const mission = await missions.findById(id)
    if (!mission) throw new MissionNotFoundError()
    return mission
  }

  return {
    overview: async (actor) => {
      assertCan(actor, 'readMissions')
      return missions.overview()
    },

    create: async (actor, projectId, input) => {
      assertCan(actor, 'manageProjects')
      assertPeriod(input.startOn, input.plannedEndOn, input.actualEndOn)
      await missions.create(projectId, input, actor.id)
      return projects.get(actor, projectId)
    },

    update: async (actor, id, change) => {
      assertCan(actor, 'manageProjects')
      const stored = await load(id)
      const { startOn, plannedEndOn, actualEndOn } = { ...stored, ...change }
      assertPeriod(startOn, plannedEndOn, actualEndOn)
      if (!(await missions.update(id, change))) throw new MissionNotFoundError()
      return projects.get(actor, stored.projectId)
    },

    remove: async (actor, id) => {
      assertCan(actor, 'manageProjects')
      const { projectId } = await load(id)
      if (!(await missions.remove(id))) throw new MissionNotFoundError()
      return projects.get(actor, projectId)
    },
  }
}
