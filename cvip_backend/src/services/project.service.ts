/** Business rules of the projects: rights, client, period, technical context and deletion. */
import type { MissionDetail, MissionRepository } from '../repositories/mission.repository.ts'
import type {
  ProjectDetail,
  ProjectFilter,
  ProjectPage,
  ProjectRepository,
  ProjectValues,
  ProjectValuesChange,
  SkillOption,
} from '../repositories/project.repository.ts'
import { assertCan } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'
import { assertPeriod } from './period.ts'
import { ProjectNotFoundError } from './project.errors.ts'

/** Values of a new project; its skills are names, resolved in the referential. */
export interface ProjectInput extends ProjectValues {
  skills: string[]
}

/** Fields of a project to change; `skills` replaces the whole list. */
export interface ProjectChange extends ProjectValuesChange {
  skills?: string[]
}

/** Criteria of the list as asked: `mine` keeps the projects of the clients the user follows. */
export interface ProjectListRequest extends Omit<ProjectFilter, 'ownerId'> {
  mine?: boolean
}

/** Sheet of a project: the project and its missions. */
export interface ProjectSheet {
  project: ProjectDetail
  missions: MissionDetail[]
}

/** Identifiers of the skills of these names, created when unknown; a merged or repeated name counts once. */
export type SkillResolver = (names: string[], author: AuthUser) => Promise<string[]>

/** Project use cases; every one needs the `manageProjects` capability. */
export interface ProjectService {
  list: (actor: AuthUser, request: ProjectListRequest) => Promise<ProjectPage>
  /** Skills that can filter the list. */
  listSkills: (actor: AuthUser) => Promise<SkillOption[]>
  get: (actor: AuthUser, id: string) => Promise<ProjectSheet>
  create: (actor: AuthUser, input: ProjectInput) => Promise<ProjectSheet>
  update: (actor: AuthUser, id: string, change: ProjectChange) => Promise<ProjectSheet>
  /** Deletes a project that has no mission. */
  remove: (actor: AuthUser, id: string) => Promise<void>
}

/** Creates the project service on its repository, the missions of the sheets and the skill referential. */
export const createProjectService = (
  projects: ProjectRepository,
  missions: Pick<MissionRepository, 'listByProject'>,
  resolveSkills: SkillResolver,
): ProjectService => {
  /** Project as stored, or `ProjectNotFoundError`. */
  const load = async (id: string): Promise<ProjectDetail> => {
    const project = await projects.findById(id)
    if (!project) throw new ProjectNotFoundError()
    return project
  }

  /** Sheet of a project as stored. */
  const loadSheet = async (id: string): Promise<ProjectSheet> => {
    const [project, list] = await Promise.all([load(id), missions.listByProject(id)])
    return { project, missions: list }
  }

  return {
    list: async (actor, { mine, ...filter }) => {
      assertCan(actor, 'manageProjects')
      return projects.list(mine ? { ...filter, ownerId: actor.id } : filter)
    },

    listSkills: async (actor) => {
      assertCan(actor, 'manageProjects')
      return projects.listSkills()
    },

    get: async (actor, id) => {
      assertCan(actor, 'manageProjects')
      return loadSheet(id)
    },

    create: async (actor, { skills, ...values }) => {
      assertCan(actor, 'manageProjects')
      assertPeriod(values.startOn, values.endOn)
      return loadSheet(await projects.create(values, await resolveSkills(skills, actor)))
    },

    update: async (actor, id, { skills, ...values }) => {
      assertCan(actor, 'manageProjects')
      const stored = await load(id)
      const { startOn, endOn } = { ...stored, ...values }
      assertPeriod(startOn, endOn)
      const skillIds = skills && (await resolveSkills(skills, actor))
      if (!(await projects.update(id, values, skillIds))) throw new ProjectNotFoundError()
      return loadSheet(id)
    },

    remove: async (actor, id) => {
      assertCan(actor, 'manageProjects')
      if (!(await projects.remove(id))) throw new ProjectNotFoundError()
    },
  }
}
