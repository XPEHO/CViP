/** Business rules of the running missions added by the consultants: a commercial creates them, or leaves them on the CV only. */
import type {
  DeclaredMission,
  DeclaredMissionRepository,
  DeclaredMissionValues,
} from '../repositories/declared-mission.repository.ts'
import { assertCan } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import { assertPeriod } from './period.ts'
import { MissionNotFoundError } from './project.errors.ts'
import type { ProjectService, ProjectSheet } from './project.service.ts'

/** Use cases of the missions added by the consultants; every one needs the `manageProjects` capability. */
export interface DeclaredMissionService {
  /** Those a commercial has yet to create or to dismiss. */
  list: (actor: AuthUser) => Promise<DeclaredMission[]>
  /** Leaves one on the CV only, or offers it again. */
  setDismissed: (actor: AuthUser, id: string, dismissed: boolean) => Promise<void>
  /** Creates the mission, linked to the CV of the consultant; returns the sheet of its project. */
  createMission: (
    actor: AuthUser,
    id: string,
    values: DeclaredMissionValues,
  ) => Promise<ProjectSheet>
}

/** Creates the service of the missions added by the consultants. */
export const createDeclaredMissionService = (
  declared: DeclaredMissionRepository,
  projects: Pick<ProjectService, 'get'>,
): DeclaredMissionService => ({
  list: async (actor) => {
    assertCan(actor, 'manageProjects')
    return declared.list()
  },

  setDismissed: async (actor, id, dismissed) => {
    assertCan(actor, 'manageProjects')
    if (!(await declared.setDismissed(id, dismissed))) throw new MissionNotFoundError()
  },

  createMission: async (actor, id, values) => {
    assertCan(actor, 'manageProjects')
    assertPeriod(values.startOn, values.plannedEndOn)
    return projects.get(actor, await declared.createMission(id, values, actor.id))
  },
})
