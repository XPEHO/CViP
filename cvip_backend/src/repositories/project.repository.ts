/** Project repository: the projects of the clients, their technical context and the list filters. */
import type { DataSource, EntityManager, SelectQueryBuilder } from 'typeorm'
import { Client } from '../entities/Client.ts'
import type { CitationRule } from '../entities/Client.ts'
import { Consultant } from '../entities/Consultant.ts'
import { Mission } from '../entities/Mission.ts'
import { Project, ProjectSkill } from '../entities/Project.ts'
import type { PeriodStatus } from '../entities/Project.ts'
import { Sector } from '../entities/Sector.ts'
import { Skill } from '../entities/Skill.ts'
import { User } from '../entities/User.ts'
import {
  ProjectDuplicateError,
  ProjectInvalidReferenceError,
  ProjectNotEmptyError,
} from '../services/project.errors.ts'
import { isForeignKeyViolation, isUniqueViolation } from '../utils/pg-error.ts'
import { escapeLike } from '../utils/validation.ts'
import { isClientActive } from './client-lock.ts'
import { periodStatus } from './period-status.ts'
import { PROJECT_SKILLS, replaceSkills, withSkills } from './skill-links.ts'
import { accountLabel } from './user.repository.ts'

/** Values of a project written at creation, its skills aside. */
export interface ProjectValues {
  clientId: string
  name: string
  /** Limited Markdown, empty when not given. */
  description: string
  startOn: string
  endOn: string | null
}

/** Fields of a project to change; its client never changes. */
export type ProjectValuesChange = Partial<Omit<ProjectValues, 'clientId'>>

/** Criteria of the project list. */
export interface ProjectFilter {
  /** Text searched in the project, its description and the name of its client. */
  q?: string
  clientId?: string
  skillId?: string
  status?: PeriodStatus
  /** Business owner of the client. */
  ownerId?: string
  offset: number
  limit: number
}

/** Project as a row of the list. */
export interface ProjectSummary {
  id: string
  name: string
  clientId: string
  clientName: string
  startOn: string
  endOn: string | null
  status: PeriodStatus
  /** Number of different consultants with a mission on the project. */
  consultantCount: number
  /** Those consultants, by name. */
  consultants: ProjectConsultant[]
  skills: string[]
}

/** Consultant with a mission on a project. */
export interface ProjectConsultant {
  id: string
  name: string
}

/** One page of the project list, with the number of projects matching the criteria. */
export interface ProjectPage {
  items: ProjectSummary[]
  total: number
}

/** Project with its client, without its missions. */
export interface ProjectDetail extends ProjectSummary {
  description: string
  citationRule: CitationRule
  anonymizedLabel: string | null
  sectorName: string | null
  /** Business owner of the client. */
  ownerName: string
  createdAt: Date
}

/** Skill offered as a filter. */
export interface SkillOption {
  id: string
  name: string
}

/** Persistence operations of the projects. */
export interface ProjectRepository {
  list: (filter: ProjectFilter) => Promise<ProjectPage>
  /** Skills in the technical context of at least one project, by name. */
  listSkills: () => Promise<SkillOption[]>
  findById: (id: string) => Promise<ProjectDetail | null>
  /** Creates a project for an active client (`ProjectInvalidReferenceError` otherwise); returns its identifier. */
  create: (values: ProjectValues, skillIds: string[]) => Promise<string>
  /** Changes the fields given, and the skills when given; `false` when the project does not exist. */
  update: (id: string, values: ProjectValuesChange, skillIds?: string[]) => Promise<boolean>
  /** Deletes a project without missions (`ProjectNotEmptyError` otherwise); `false` when it does not exist. */
  remove: (id: string) => Promise<boolean>
}

/** State of the project `p`. */
const STATUS = periodStatus('p.startOn', 'p.endOn')

/** Adds to each project the consultants with a mission on it, by name. */
const withConsultants = async <T extends { id: string }>(
  manager: EntityManager,
  rows: T[],
): Promise<(T & { consultants: ProjectConsultant[] })[]> => {
  const found = rows.length
    ? await manager
        .createQueryBuilder(Mission, 'm')
        .innerJoin(Consultant, 'co', 'co.id = m.consultantId')
        .select('m.projectId', 'projectId')
        .addSelect('co.id', 'id')
        .addSelect(`co.firstName || ' ' || co.lastName`, 'name')
        .where('m.projectId IN (:...ids)', { ids: rows.map((row) => row.id) })
        .groupBy('m.projectId')
        .addGroupBy('co.id')
        .orderBy('lower(co.lastName)')
        .addOrderBy('lower(co.firstName)')
        .addOrderBy('co.id')
        .getRawMany<ProjectConsultant & { projectId: string }>()
    : []
  return rows.map((row) => ({
    ...row,
    consultants: found
      .filter((consultant) => consultant.projectId === row.id)
      .map(({ id, name }) => ({ id, name })),
  }))
}

/** Translates a uniqueness violation into the duplicate error, rethrows any other error. */
const translateDuplicate = (err: unknown): never => {
  if (isUniqueViolation(err)) throw new ProjectDuplicateError()
  throw err
}

/** Adds the criteria of the list to a query on the aliases `p` (project) and `c` (client). */
const applyFilter = (
  query: SelectQueryBuilder<Project>,
  { q, clientId, skillId, status, ownerId }: ProjectFilter,
): SelectQueryBuilder<Project> => {
  if (q) {
    query.andWhere('(p.name ILIKE :q OR c.name ILIKE :q OR p.description ILIKE :q)', {
      q: `%${escapeLike(q)}%`,
    })
  }
  if (clientId) query.andWhere('p.clientId = :clientId', { clientId })
  if (ownerId) query.andWhere('c.ownerId = :ownerId', { ownerId })
  if (status) query.andWhere(`${STATUS} = :status`, { status })
  if (skillId) {
    query
      .innerJoin(ProjectSkill, 'ps', 'ps.projectId = p.id AND ps.skillId = :skillId')
      .setParameter('skillId', skillId)
  }
  return query
}

/** Creates the project repository. */
export const createProjectRepository = (dataSource: DataSource): ProjectRepository => {
  const { manager } = dataSource
  const projects = dataSource.getRepository(Project)

  /** Projects with their client, before any column is chosen. */
  const withClient = () =>
    projects.createQueryBuilder('p').innerJoin(Client, 'c', 'c.id = p.clientId')

  /** Query of the columns of a row of the list, its skills aside. */
  const selectSummaries = () =>
    withClient()
      .select('p.id', 'id')
      .addSelect('p.name', 'name')
      .addSelect('p.clientId', 'clientId')
      .addSelect('c.name', 'clientName')
      // As text: the driver would turn a date into a local midnight.
      .addSelect(`to_char(p.startOn, 'YYYY-MM-DD')`, 'startOn')
      .addSelect(`to_char(p.endOn, 'YYYY-MM-DD')`, 'endOn')
      .addSelect(STATUS, 'status')
      .addSelect(
        (sub) =>
          sub
            .select('cast(count(DISTINCT m.consultantId) as int)')
            .from(Mission, 'm')
            .where('m.projectId = p.id'),
        'consultantCount',
      )

  return {
    list: async (filter) => {
      const [rows, total] = await Promise.all([
        applyFilter(selectSummaries(), filter)
          .orderBy('p.startOn', 'DESC')
          .addOrderBy('lower(p.name)')
          .addOrderBy('p.id')
          .offset(filter.offset)
          .limit(filter.limit)
          .getRawMany<Omit<ProjectSummary, 'skills' | 'consultants'>>(),
        applyFilter(withClient(), filter).getCount(),
      ])
      const skilled = await withSkills(manager, PROJECT_SKILLS, rows)
      return { items: await withConsultants(manager, skilled), total }
    },

    listSkills: () =>
      dataSource
        .getRepository(Skill)
        .createQueryBuilder('s')
        .select('s.id', 'id')
        .addSelect('s.name', 'name')
        .where((query) => {
          const used = query.subQuery().select('ps.skillId').from(ProjectSkill, 'ps').getQuery()
          return `s.id IN ${used}`
        })
        .orderBy('lower(s.name)')
        .getRawMany<SkillOption>(),

    findById: async (id) => {
      const row = await selectSummaries()
        .innerJoin(User, 'o', 'o.id = c.ownerId')
        .leftJoin(Sector, 'se', 'se.id = c.sectorId')
        .addSelect('p.description', 'description')
        .addSelect('c.citationRule', 'citationRule')
        .addSelect('c.anonymizedLabel', 'anonymizedLabel')
        .addSelect('se.nameFr', 'sectorName')
        .addSelect(accountLabel('o'), 'ownerName')
        .addSelect('p.createdAt', 'createdAt')
        .where('p.id = :id', { id })
        .getRawOne<Omit<ProjectDetail, 'skills' | 'consultants'>>()
      if (!row) return null
      const [project] = await withConsultants(
        manager,
        await withSkills(manager, PROJECT_SKILLS, [row]),
      )
      return project ?? null
    },

    create: async (values, skillIds) => {
      try {
        return await dataSource.transaction(async (manager) => {
          if (!(await isClientActive(manager, values.clientId))) {
            throw new ProjectInvalidReferenceError()
          }
          const { id } = await manager.save(manager.create(Project, values))
          await replaceSkills(manager, PROJECT_SKILLS, id, skillIds)
          return id
        })
      } catch (err) {
        return translateDuplicate(err)
      }
    },

    update: async (id, values, skillIds) => {
      try {
        return await dataSource.transaction(async (manager) => {
          // The lock keeps two concurrent replacements of the skills apart.
          const stored = await manager.findOne(Project, {
            select: { id: true },
            where: { id },
            lock: { mode: 'pessimistic_write' },
          })
          if (!stored) return false
          if (Object.keys(values).length > 0) await manager.update(Project, { id }, values)
          if (skillIds) await replaceSkills(manager, PROJECT_SKILLS, id, skillIds)
          return true
        })
      } catch (err) {
        return translateDuplicate(err)
      }
    },

    remove: async (id) => {
      try {
        return !!(await projects.delete({ id })).affected
      } catch (err) {
        if (isForeignKeyViolation(err)) throw new ProjectNotEmptyError()
        throw err
      }
    },
  }
}
