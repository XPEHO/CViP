/** Mission repository: the consultants on the projects, and the view of the missions that are not over. */
import type { DataSource, EntityManager, SelectQueryBuilder } from 'typeorm'
import { Client } from '../entities/Client.ts'
import { Consultant } from '../entities/Consultant.ts'
import { MasterCv } from '../entities/MasterCv.ts'
import { Mission, MissionSkill } from '../entities/Mission.ts'
import { Project } from '../entities/Project.ts'
import type { PeriodStatus } from '../entities/Project.ts'
import {
  MissionDuplicateError,
  MissionInvalidReferenceError,
  ProjectNotFoundError,
} from '../services/project.errors.ts'
import { isUniqueViolation } from '../utils/pg-error.ts'
import { lockCvOf } from './cv-mission-rows.ts'
import { periodStatus } from './period-status.ts'

/** Values of a mission entered by the commercial. */
export interface MissionValues {
  consultantId: string
  role: string
  /** Share of the working time, in percent. */
  occupancy: number
  startOn: string
  plannedEndOn: string | null
  actualEndOn: string | null
}

/** Fields of a mission the commercial may change; the consultant never changes. */
export type MissionValuesChange = Partial<Omit<MissionValues, 'consultantId'>>

/** Mission as the sheet of its project shows it. */
export interface MissionDetail extends MissionValues {
  id: string
  projectId: string
  consultantName: string
  /** Job title written on the consultant's master CV. */
  consultantJobTitle: string | null
  status: PeriodStatus
  /** Whether the consultant has written what they did and with which skills. */
  described: boolean
}

/** Mission that is not over, as the view of the missions shows it. */
export interface CurrentMission extends Pick<
  MissionValues,
  'consultantId' | 'role' | 'startOn' | 'plannedEndOn' | 'actualEndOn'
> {
  id: string
  projectId: string
  projectName: string
  clientId: string
  clientName: string
  status: PeriodStatus
}

/** Active consultant of the view of the missions. */
export interface MissionConsultant {
  id: string
  name: string
  jobTitle: string | null
}

/** Active consultants and their missions that are not over, those to come included. */
export interface MissionOverview {
  consultants: MissionConsultant[]
  missions: CurrentMission[]
}

/** Persistence operations of the missions. */
export interface MissionRepository {
  /** Missions of a project, by start date. */
  listByProject: (projectId: string) => Promise<MissionDetail[]>
  overview: () => Promise<MissionOverview>
  /** Mission as stored, or `null`. */
  findById: (id: string) => Promise<Mission | null>
  /** Creates a mission for an active consultant (`MissionInvalidReferenceError` otherwise). */
  create: (projectId: string, values: MissionValues, createdBy: string) => Promise<void>
  /** `false` when the mission does not exist. */
  update: (id: string, values: MissionValuesChange) => Promise<boolean>
  /** `false` when the mission does not exist. */
  remove: (id: string) => Promise<boolean>
}

/** State of the mission `m`: it lasts until its actual end, whatever was planned. */
const STATUS = periodStatus('m.startOn', 'm.actualEndOn')

/** Translates a uniqueness violation into the duplicate error, rethrows any other error. */
const translateDuplicate = (err: unknown): never => {
  if (isUniqueViolation(err)) throw new MissionDuplicateError()
  throw err
}

/** Creates the mission repository. */
export const createMissionRepository = (dataSource: DataSource): MissionRepository => {
  const { manager } = dataSource
  const missions = dataSource.getRepository(Mission)

  /** Query of the columns of a mission; what its consultant wrote stays on their CV. */
  const selectMissions = (): SelectQueryBuilder<Mission> =>
    missions
      .createQueryBuilder('m')
      .innerJoin(Consultant, 'co', 'co.id = m.consultantId')
      .leftJoin(MasterCv, 'cv', 'cv.consultantId = co.id')
      .select('m.id', 'id')
      .addSelect('m.projectId', 'projectId')
      .addSelect('m.consultantId', 'consultantId')
      .addSelect(`co.firstName || ' ' || co.lastName`, 'consultantName')
      .addSelect('cv.jobTitleFr', 'consultantJobTitle')
      .addSelect('m.role', 'role')
      .addSelect('m.occupancy', 'occupancy')
      // As text: the driver would turn a date into a local midnight.
      .addSelect(`to_char(m.startOn, 'YYYY-MM-DD')`, 'startOn')
      .addSelect(`to_char(m.plannedEndOn, 'YYYY-MM-DD')`, 'plannedEndOn')
      .addSelect(`to_char(m.actualEndOn, 'YYYY-MM-DD')`, 'actualEndOn')
      .addSelect(STATUS, 'status')
      .addSelect(
        (skills) =>
          skills
            .select(`m.achievements <> '' AND count(*) > 0`)
            .from(MissionSkill, 'ms')
            .where('ms.missionId = m.id'),
        'described',
      )

  /** Runs `write` on a mission once the master CV of its consultant is locked; `false` when the mission does not exist. */
  const withLockedCv = (id: string, write: (manager: EntityManager) => Promise<boolean>) =>
    dataSource.transaction(async (manager) => {
      const stored = await manager.findOne(Mission, {
        select: { id: true, consultantId: true },
        where: { id },
      })
      if (!stored) return false
      await lockCvOf(manager, stored.consultantId)
      return write(manager)
    })

  return {
    listByProject: (projectId) =>
      selectMissions()
        .where('m.projectId = :projectId', { projectId })
        .orderBy('m.startOn')
        .addOrderBy('lower(co.lastName)')
        .addOrderBy('m.id')
        .getRawMany<MissionDetail>(),

    overview: async () => {
      const [consultants, current] = await Promise.all([
        manager
          .createQueryBuilder(Consultant, 'co')
          .leftJoin(MasterCv, 'cv', 'cv.consultantId = co.id')
          .select('co.id', 'id')
          .addSelect(`co.firstName || ' ' || co.lastName`, 'name')
          .addSelect('cv.jobTitleFr', 'jobTitle')
          .where('co.active')
          .orderBy('lower(co.lastName)')
          .addOrderBy('lower(co.firstName)')
          .addOrderBy('co.id')
          .getRawMany<MissionConsultant>(),
        missions
          .createQueryBuilder('m')
          .innerJoin(Consultant, 'co', 'co.id = m.consultantId AND co.active')
          .innerJoin(Project, 'p', 'p.id = m.projectId')
          .innerJoin(Client, 'c', 'c.id = p.clientId')
          .select('m.id', 'id')
          .addSelect('m.consultantId', 'consultantId')
          .addSelect('p.id', 'projectId')
          .addSelect('p.name', 'projectName')
          .addSelect('c.id', 'clientId')
          .addSelect('c.name', 'clientName')
          .addSelect('m.role', 'role')
          .addSelect(`to_char(m.startOn, 'YYYY-MM-DD')`, 'startOn')
          .addSelect(`to_char(m.plannedEndOn, 'YYYY-MM-DD')`, 'plannedEndOn')
          .addSelect(`to_char(m.actualEndOn, 'YYYY-MM-DD')`, 'actualEndOn')
          .addSelect(STATUS, 'status')
          .where(`${STATUS} <> 'ended'`)
          .orderBy('m.startOn')
          .addOrderBy('m.id')
          .getRawMany<CurrentMission>(),
      ])
      return { consultants, missions: current }
    },

    findById: (id) => missions.findOneBy({ id }),

    create: async (projectId, values, createdBy) => {
      try {
        await dataSource.transaction(async (manager) => {
          // Both rows stay locked until the write commits: neither the deletion of the project nor the
          // deactivation of the consultant can slip in between.
          const project = await manager.findOne(Project, {
            select: { id: true },
            where: { id: projectId },
            lock: { mode: 'pessimistic_read' },
          })
          if (!project) throw new ProjectNotFoundError()
          const consultant = await manager.findOne(Consultant, {
            select: { id: true },
            where: { id: values.consultantId, active: true },
            lock: { mode: 'pessimistic_read' },
          })
          if (!consultant) throw new MissionInvalidReferenceError()
          await manager.insert(Mission, { ...values, projectId, createdBy })
        })
      } catch (err) {
        translateDuplicate(err)
      }
    },

    update: (id, values) =>
      withLockedCv(
        id,
        async (manager) => !!(await manager.update(Mission, { id }, values)).affected,
      ).catch(translateDuplicate),

    remove: (id) =>
      withLockedCv(id, async (manager) => !!(await manager.delete(Mission, { id })).affected),
  }
}
