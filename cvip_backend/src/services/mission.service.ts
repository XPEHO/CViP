/** Business rules of the missions: the commercial sets who, what role and when, the consultant fills in the rest. */
import type {
  ContributionValues,
  MissionDetail,
  MissionRepository,
  MissionValues,
  MissionValuesChange,
  OwnMission,
} from '../repositories/mission.repository.ts'
import { ForbiddenError } from './auth.errors.ts'
import { assertCan } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import { assertPeriod } from './period.ts'
import { MissionNotFoundError } from './project.errors.ts'
import type { ProjectService, ProjectSheet, SkillResolver } from './project.service.ts'

/** What a consultant fills in about their mission; `skills` (names) replaces the whole list. */
export interface Contribution extends ContributionValues {
  skills?: string[]
}

/** Mission use cases: the writes of the commercial need `manageProjects`, the others the mission of the user. */
export interface MissionService {
  /** Puts a consultant on a project; returns the sheet of the project. */
  create: (actor: AuthUser, projectId: string, input: MissionValues) => Promise<ProjectSheet>
  /** Changes the role, the share of time or the dates; returns the sheet of the project. */
  update: (actor: AuthUser, id: string, change: MissionValuesChange) => Promise<ProjectSheet>
  /** Deletes a mission with what the consultant filled in; returns the sheet of the project. */
  remove: (actor: AuthUser, id: string) => Promise<ProjectSheet>
  /** Missions of the signed-in consultant. */
  listOwn: (actor: AuthUser) => Promise<OwnMission[]>
  /** One of the missions of the signed-in consultant. */
  getOwn: (actor: AuthUser, id: string) => Promise<OwnMission>
  contribute: (actor: AuthUser, id: string, contribution: Contribution) => Promise<OwnMission>
}

/** Whether the consultant has described the mission: what they did and with which skills. */
export const isDescribed = (mission: Pick<MissionDetail, 'achievements' | 'skills'>): boolean =>
  mission.achievements !== '' && mission.skills.length > 0

/** Creates the mission service on its repository, the project sheets and the skill referential. */
export const createMissionService = (
  missions: MissionRepository,
  projects: Pick<ProjectService, 'get'>,
  resolveSkills: SkillResolver,
): MissionService => {
  /** Mission as stored, or `MissionNotFoundError`. */
  const load = async (id: string) => {
    const mission = await missions.findById(id)
    if (!mission) throw new MissionNotFoundError()
    return mission
  }

  /** Consultant record of the user, who must have one. */
  const consultantOf = (actor: AuthUser): string => {
    if (!actor.consultantId) throw new ForbiddenError()
    return actor.consultantId
  }

  /** Mission of this consultant; someone else's answers as an unknown one. */
  const loadOwn = async (id: string, consultantId: string): Promise<OwnMission> => {
    const mission = await missions.findOwn(id, consultantId)
    if (!mission) throw new MissionNotFoundError()
    return mission
  }

  return {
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

    listOwn: async (actor) => missions.listByConsultant(consultantOf(actor)),

    getOwn: async (actor, id) => loadOwn(id, consultantOf(actor)),

    contribute: async (actor, id, { skills, ...values }) => {
      const consultantId = consultantOf(actor)
      // Checked first: a refused request must not create skills in the referential.
      if ((await load(id)).consultantId !== consultantId) throw new MissionNotFoundError()
      const skillIds = skills && (await resolveSkills(skills))
      if (!(await missions.updateContribution(id, consultantId, values, skillIds))) {
        throw new MissionNotFoundError()
      }
      return loadOwn(id, consultantId)
    },
  }
}
