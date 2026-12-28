/** Running missions that consultants added to their CV and that no commercial has entered: listing, dismissal, creation. */
import { IsNull, Raw } from 'typeorm'
import type { DataSource, EntityManager } from 'typeorm'
import { Client } from '../entities/Client.ts'
import { Consultant } from '../entities/Consultant.ts'
import { CvExperienceRow, MasterCv } from '../entities/MasterCv.ts'
import { Mission } from '../entities/Mission.ts'
import { Project } from '../entities/Project.ts'
import { ClientDuplicateError } from '../services/client.errors.ts'
import { findTwin } from '../services/cv-missions.ts'
import {
  MissionDuplicateError,
  MissionInvalidReferenceError,
  MissionNotFoundError,
  ProjectDuplicateError,
  ProjectInvalidReferenceError,
} from '../services/project.errors.ts'
import { isUniqueViolation } from '../utils/pg-error.ts'
import { isClientActive } from './client-lock.ts'
import { loadSheetMissions, lockCvOf, traceOfOwn, traceOfSheet } from './cv-mission-rows.ts'
import { MISSION_SKILLS, replaceSkills } from './skill-links.ts'
import { lockConsultant } from './version-lock.ts'

/** Running mission a consultant added to their CV. */
export interface DeclaredMission {
  id: string
  consultantId: string
  consultantName: string
  /** `null` when the consultant wrote the name of the client. */
  clientId: string | null
  clientName: string
  projectName: string | null
  role: string
  startOn: string
}

/** Mission created from the one a consultant added. */
export interface DeclaredMissionValues {
  /** `null` to create a client of the name the consultant wrote. */
  clientId: string | null
  /** `null` to create the project `projectName`. */
  projectId: string | null
  projectName: string | null
  role: string
  occupancy: number
  startOn: string
  plannedEndOn: string | null
}

/** Persistence operations of the missions added by the consultants. */
export interface DeclaredMissionRepository {
  /** Those running, of the active consultants, neither dismissed nor entered by a commercial since; the oldest start first. */
  list: () => Promise<DeclaredMission[]>
  /** Dismisses one, or offers it again; `false` when there is none. */
  setDismissed: (id: string, dismissed: boolean) => Promise<boolean>
  /** Creates the mission with its missing client and project, all or nothing, in place of the consultant's one, whose texts it takes; returns the project. */
  createMission: (id: string, values: DeclaredMissionValues, createdBy: string) => Promise<string>
}

/** Result of a write; a uniqueness violation becomes the error given. */
const orDuplicate = async <T>(write: Promise<T>, duplicate: () => Error): Promise<T> => {
  try {
    return await write
  } catch (err) {
    throw isUniqueViolation(err) ? duplicate() : err
  }
}

/** Project of the new mission: the one chosen, or a new one, for a client that may be new too. */
const resolveProject = async (
  manager: EntityManager,
  row: CvExperienceRow,
  { clientId, projectId, projectName, startOn }: DeclaredMissionValues,
  createdBy: string,
): Promise<string> => {
  if (projectId) {
    const project = await manager.findOne(Project, {
      select: { id: true, clientId: true },
      where: { id: projectId },
      lock: { mode: 'pessimistic_read' },
    })
    if (!project || project.clientId !== clientId) throw new ProjectInvalidReferenceError()
    return project.id
  }
  // A client is only created under the name the consultant wrote.
  if (clientId ? !(await isClientActive(manager, clientId)) : !row.company) {
    throw new ProjectInvalidReferenceError()
  }
  const owner =
    clientId ??
    (
      await orDuplicate(
        manager.save(
          manager.create(Client, {
            name: row.company ?? '',
            citationRule: 'citable',
            ownerId: createdBy,
          }),
        ),
        () => new ClientDuplicateError('name'),
      )
    ).id
  const project = manager.create(Project, {
    clientId: owner,
    name: projectName ?? '',
    description: '',
    startOn,
    endOn: null,
  })
  return (await orDuplicate(manager.save(project), () => new ProjectDuplicateError())).id
}

/** Locks the CV holding a mission a consultant added and returns the consultant, or `null` when it is gone. */
const lockCvHolding = async (manager: EntityManager, id: string): Promise<string | null> => {
  const cv = await manager
    .createQueryBuilder(MasterCv, 'cv')
    .innerJoin(CvExperienceRow, 'e', 'e.cvId = cv.id')
    .where(`e.id = :id AND e.kind = 'mission'`, { id })
    .getOne()
  if (!cv) return null
  await lockCvOf(manager, cv.consultantId)
  return cv.consultantId
}

/** Mission a consultant added and its consultant, both locked, their CV first; `MissionNotFoundError` when it is gone. */
const lockDeclared = async (manager: EntityManager, id: string) => {
  const consultantId = await lockCvHolding(manager, id)
  if (!consultantId) throw new MissionNotFoundError()
  const row = await manager.findOne(CvExperienceRow, {
    where: { id, kind: 'mission' },
    relations: { skills: true },
  })
  if (!row) throw new MissionNotFoundError()
  const { active } = await lockConsultant(manager, consultantId)
  if (!active) throw new MissionInvalidReferenceError()
  return { row, consultantId }
}

/** Creates the repository of the missions added by the consultants. */
export const createDeclaredMissionRepository = (
  dataSource: DataSource,
): DeclaredMissionRepository => ({
  list: async () => {
    const { manager } = dataSource
    const rows = await manager.find(CvExperienceRow, {
      where: {
        kind: 'mission',
        endDate: IsNull(),
        dismissedAt: IsNull(),
        startDate: Raw((column) => `${column} <= current_date`),
      },
      relations: { client: true },
      order: { startDate: 'ASC', id: 'ASC' },
    })
    if (rows.length === 0) return []
    const consultants = await manager
      .createQueryBuilder(Consultant, 'co')
      .innerJoin(MasterCv, 'cv', 'cv.consultantId = co.id')
      .select('cv.id', 'cvId')
      .addSelect('co.id', 'id')
      .addSelect(`co.firstName || ' ' || co.lastName`, 'name')
      .where('co.active AND cv.id IN (:...cvIds)', { cvIds: rows.map((row) => row.cvId) })
      .getRawMany<{ cvId: string; id: string; name: string }>()
    const byCv = new Map(consultants.map((consultant) => [consultant.cvId, consultant]))
    const sheets = (
      await loadSheetMissions(
        manager,
        consultants.map(({ id }) => id),
      )
    ).filter(({ status }) => status !== 'upcoming')
    return rows.flatMap((row) => {
      const consultant = byCv.get(row.cvId)
      if (!consultant) return []
      const own = sheets.filter(({ consultantId }) => consultantId === consultant.id)
      // Already entered: the consultant is the one to say whether both are the same.
      if (findTwin(traceOfOwn(row), own.map(traceOfSheet))) return []
      return [
        {
          id: row.id,
          consultantId: consultant.id,
          consultantName: consultant.name,
          clientId: row.clientId,
          clientName: row.client?.name ?? row.company ?? '',
          projectName: row.projectName,
          role: row.titleFr,
          startOn: row.startDate,
        },
      ]
    })
  },

  setDismissed: (id, dismissed) =>
    dataSource.transaction(async (manager) => {
      // A save of the CV writes its rows again: without the lock, it would undo the decision.
      if (!(await lockCvHolding(manager, id))) return false
      const dismissedAt = dismissed ? new Date() : null
      const { affected } = await manager.update(
        CvExperienceRow,
        { id, kind: 'mission' },
        { dismissedAt },
      )
      return !!affected
    }),

  createMission: (id, values, createdBy) =>
    dataSource.transaction(async (manager) => {
      const { row, consultantId } = await lockDeclared(manager, id)
      const projectId = await resolveProject(manager, row, values, createdBy)
      const mission = manager.create(Mission, {
        projectId,
        consultantId,
        role: values.role,
        occupancy: values.occupancy,
        startOn: values.startOn,
        plannedEndOn: values.plannedEndOn,
        // Ended by the consultant since the commercial opened it.
        actualEndOn: row.endDate,
        teamContext: row.teamContext,
        achievements: row.descriptionFr ?? '',
        cvPosition: row.position,
        createdBy,
      })
      await orDuplicate(manager.save(mission), () => new MissionDuplicateError())
      await replaceSkills(
        manager,
        MISSION_SKILLS,
        mission.id,
        row.skills.map((skill) => skill.id),
      )
      await manager.delete(CvExperienceRow, { id })
      return projectId
    }),
})
