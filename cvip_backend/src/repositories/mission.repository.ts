/** Mission repository: the consultants on the projects, and what each one fills in about their mission. */
import type { DataSource, SelectQueryBuilder } from 'typeorm'
import { Client } from '../entities/Client.ts'
import { Consultant } from '../entities/Consultant.ts'
import { MasterCv } from '../entities/MasterCv.ts'
import { Mission } from '../entities/Mission.ts'
import { Project } from '../entities/Project.ts'
import type { PeriodStatus } from '../entities/Project.ts'
import { Sector } from '../entities/Sector.ts'
import { User } from '../entities/User.ts'
import {
  MissionDuplicateError,
  MissionInvalidReferenceError,
  ProjectNotFoundError,
} from '../services/project.errors.ts'
import { isUniqueViolation } from '../utils/pg-error.ts'
import { periodStatus } from './period-status.ts'
import {
  findSkillNames,
  MISSION_SKILLS,
  PROJECT_SKILLS,
  replaceSkills,
  withSkills,
} from './skill-links.ts'
import { accountLabel } from './user.repository.ts'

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

/** Part of a mission filled in by its consultant, the skills aside. */
export interface ContributionValues {
  teamContext?: string | null
  /** Limited Markdown. */
  achievements?: string
}

/** Mission as the sheet of its project shows it. */
export interface MissionDetail extends MissionValues {
  id: string
  projectId: string
  consultantName: string
  /** Job title written on the consultant's master CV. */
  consultantJobTitle: string | null
  status: PeriodStatus
  teamContext: string | null
  achievements: string
  skills: string[]
}

/** Mission as its consultant sees it, with the project it belongs to. */
export interface OwnMission extends MissionDetail {
  projectName: string
  projectDescription: string
  projectSkills: string[]
  clientName: string
  sectorName: string | null
  /** Business owner of the client. */
  ownerName: string
  createdByName: string
  createdAt: Date
}

/** Persistence operations of the missions. */
export interface MissionRepository {
  /** Missions of a project, by start date. */
  listByProject: (projectId: string) => Promise<MissionDetail[]>
  /** Missions of a consultant, the latest first. */
  listByConsultant: (consultantId: string) => Promise<OwnMission[]>
  /** Mission of this consultant; `null` when it does not exist or belongs to someone else. */
  findOwn: (id: string, consultantId: string) => Promise<OwnMission | null>
  /** Mission as stored, or `null`. */
  findById: (id: string) => Promise<Mission | null>
  /** Creates a mission for an active consultant (`MissionInvalidReferenceError` otherwise). */
  create: (projectId: string, values: MissionValues, createdBy: string) => Promise<void>
  /** `false` when the mission does not exist. */
  update: (id: string, values: MissionValuesChange) => Promise<boolean>
  /** Saves what the consultant fills in, and the skills when given; `false` when the mission is not theirs. */
  updateContribution: (
    id: string,
    consultantId: string,
    values: ContributionValues,
    skillIds?: string[],
  ) => Promise<boolean>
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

  /** Query of the columns of a mission, its skills aside. */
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
      .addSelect('m.teamContext', 'teamContext')
      .addSelect('m.achievements', 'achievements')

  /** Query of the missions with what their consultant sees of the project. */
  const selectOwn = () =>
    selectMissions()
      .innerJoin(Project, 'p', 'p.id = m.projectId')
      .innerJoin(Client, 'c', 'c.id = p.clientId')
      .innerJoin(User, 'o', 'o.id = c.ownerId')
      .innerJoin(User, 'a', 'a.id = m.createdBy')
      .leftJoin(Sector, 'se', 'se.id = c.sectorId')
      .addSelect('p.name', 'projectName')
      .addSelect('p.description', 'projectDescription')
      .addSelect('c.name', 'clientName')
      .addSelect('se.nameFr', 'sectorName')
      .addSelect(accountLabel('o'), 'ownerName')
      .addSelect(accountLabel('a'), 'createdByName')
      .addSelect('m.createdAt', 'createdAt')

  /** Adds the skills of the missions and of their projects to the rows read for a consultant. */
  const withAllSkills = async (
    rows: Omit<OwnMission, 'skills' | 'projectSkills'>[],
  ): Promise<OwnMission[]> => {
    const [own, names] = await Promise.all([
      withSkills(manager, MISSION_SKILLS, rows),
      findSkillNames(manager, PROJECT_SKILLS, [...new Set(rows.map((row) => row.projectId))]),
    ])
    return own.map((row) => ({ ...row, projectSkills: names.get(row.projectId) ?? [] }))
  }

  return {
    listByProject: async (projectId) =>
      withSkills(
        manager,
        MISSION_SKILLS,
        await selectMissions()
          .where('m.projectId = :projectId', { projectId })
          .orderBy('m.startOn')
          .addOrderBy('lower(co.lastName)')
          .addOrderBy('m.id')
          .getRawMany<Omit<MissionDetail, 'skills'>>(),
      ),

    listByConsultant: async (consultantId) =>
      withAllSkills(
        await selectOwn()
          .where('m.consultantId = :consultantId', { consultantId })
          .orderBy('m.startOn', 'DESC')
          .addOrderBy('m.id')
          .getRawMany(),
      ),

    findOwn: async (id, consultantId) => {
      const rows = await selectOwn()
        .where('m.id = :id AND m.consultantId = :consultantId', { id, consultantId })
        .getRawMany<Omit<OwnMission, 'skills' | 'projectSkills'>>()
      return (await withAllSkills(rows))[0] ?? null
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

    update: async (id, values) => {
      try {
        return !!(await missions.update({ id }, values)).affected
      } catch (err) {
        return translateDuplicate(err)
      }
    },

    updateContribution: (id, consultantId, values, skillIds) =>
      dataSource.transaction(async (manager) => {
        // The lock keeps two concurrent replacements of the skills apart.
        const stored = await manager.findOne(Mission, {
          select: { id: true },
          where: { id, consultantId },
          lock: { mode: 'pessimistic_write' },
        })
        if (!stored) return false
        if (Object.keys(values).length > 0) await manager.update(Mission, { id }, values)
        if (skillIds) await replaceSkills(manager, MISSION_SKILLS, id, skillIds)
        return true
      }),

    remove: async (id) => !!(await missions.delete({ id })).affected,
  }
}
