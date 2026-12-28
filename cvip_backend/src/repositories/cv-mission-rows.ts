/** Reading and writing of the experiences of a master CV: the missions of the commercial team, and what the consultant typed. */
import { randomUUID } from 'node:crypto'
import type { CvContent } from 'cvip_cv_render/document'
import { In } from 'typeorm'
import type { EntityManager } from 'typeorm'
import { Client } from '../entities/Client.ts'
import type { CitationRule } from '../entities/Client.ts'
import { CvExperienceRow, MasterCv } from '../entities/MasterCv.ts'
import { Mission, MissionSkill } from '../entities/Mission.ts'
import { Project } from '../entities/Project.ts'
import type { PeriodStatus } from '../entities/Project.ts'
import { User } from '../entities/User.ts'
import { citedClientName } from '../services/cv-citation.ts'
import { arrangeEntries, findTwin } from '../services/cv-missions.ts'
import type {
  CvEntry,
  CvMissionInput,
  MissionTrace,
  UpcomingMission,
} from '../services/cv-missions.ts'
import { ClientInvalidReferenceError } from '../services/client.errors.ts'
import { isClientActive } from './client-lock.ts'
import { periodStatus } from './period-status.ts'
import { MISSION_SKILLS, replaceSkills, withSkills } from './skill-links.ts'
import { accountLabel } from './user.repository.ts'

/** Mission of a commercial, as a CV reads it. */
export interface SheetMission {
  id: string
  consultantId: string
  role: string
  startOn: string
  actualEndOn: string | null
  status: PeriodStatus
  position: number | null
  teamContext: string | null
  achievements: string
  projectName: string
  clientId: string
  clientName: string
  citationRule: CitationRule
  anonymizedLabel: string | null
  ownerName: string
}

/** Missions entered by the commercial team for these consultants, not started ones included. */
export const loadSheetMissions = (
  manager: EntityManager,
  consultantIds: string[],
): Promise<SheetMission[]> =>
  consultantIds.length === 0
    ? Promise.resolve([])
    : manager
        .createQueryBuilder(Mission, 'm')
        .innerJoin(Project, 'p', 'p.id = m.projectId')
        .innerJoin(Client, 'c', 'c.id = p.clientId')
        .innerJoin(User, 'o', 'o.id = c.ownerId')
        .select('m.id', 'id')
        .addSelect('m.consultantId', 'consultantId')
        .addSelect('m.role', 'role')
        // As text: the driver would turn a date into a local midnight.
        .addSelect(`to_char(m.startOn, 'YYYY-MM-DD')`, 'startOn')
        .addSelect(`to_char(m.actualEndOn, 'YYYY-MM-DD')`, 'actualEndOn')
        .addSelect(periodStatus('m.startOn', 'm.actualEndOn'), 'status')
        .addSelect('m.cvPosition', 'position')
        .addSelect('m.teamContext', 'teamContext')
        .addSelect('m.achievements', 'achievements')
        .addSelect('p.name', 'projectName')
        .addSelect('c.id', 'clientId')
        .addSelect('c.name', 'clientName')
        .addSelect('c.citationRule', 'citationRule')
        .addSelect('c.anonymizedLabel', 'anonymizedLabel')
        .addSelect(accountLabel('o'), 'ownerName')
        .where('m.consultantId IN (:...consultantIds)', { consultantIds })
        .orderBy('m.startOn')
        .addOrderBy('m.id')
        .getRawMany<SheetMission>()

/** Client and dates of a mission of the commercial, to find it among those a consultant typed. */
export const traceOfSheet = (mission: SheetMission): MissionTrace => ({
  id: mission.id,
  clientId: mission.clientId,
  clientNames: [mission.clientName, citedClientName(mission) ?? mission.clientName],
  startDate: mission.startOn,
  endDate: mission.actualEndOn,
})

/** Client and dates of a mission typed by a consultant; its client is loaded with it. */
export const traceOfOwn = (row: CvExperienceRow): MissionTrace & { keptApartFrom: string[] } => ({
  id: row.id,
  clientId: row.clientId,
  clientNames: [row.client?.name ?? row.company ?? ''],
  startDate: row.startDate,
  endDate: row.endDate,
  keptApartFrom: row.keptApartFrom,
})

/** Name of the client of a typed experience, as the CV may write it; empty when it must not be mentioned. */
const citedCompany = ({ client, company }: CvExperienceRow): string =>
  client ? (citedClientName({ ...client, clientName: client.name }) ?? '') : (company ?? '')

/** Experience typed by the consultant, with its mission unless it comes before XPEHO. */
const typedEntry = (row: CvExperienceRow, linked: MissionTrace[]): CvEntry => ({
  position: row.position,
  experience: {
    kind: row.kind,
    // Left out rather than `null`: the contents stored by the versions have no such key.
    ...(row.contract ? { contract: row.contract } : {}),
    company: citedCompany(row),
    title: row.titleFr,
    startDate: row.startDate,
    endDate: row.endDate,
    description: row.descriptionFr ?? '',
    skills: row.skills.map((skill) => skill.name),
  },
  mission:
    row.kind === 'mission'
      ? {
          id: row.id,
          linked: false,
          clientId: row.clientId,
          clientName: row.client?.name ?? row.company ?? '',
          projectName: row.projectName,
          teamContext: row.teamContext,
          ownerName: null,
          keptApartFrom: row.keptApartFrom,
          twinId: findTwin(traceOfOwn(row), linked),
        }
      : null,
})

/** Experience of a mission of the commercial. */
const sheetEntry = (mission: SheetMission & { skills: string[] }): CvEntry => ({
  position: mission.position,
  experience: {
    kind: 'mission',
    company: citedClientName(mission) ?? '',
    title: mission.role,
    startDate: mission.startOn,
    endDate: mission.actualEndOn,
    description: mission.achievements,
    skills: mission.skills,
  },
  mission: {
    id: mission.id,
    linked: true,
    clientId: mission.clientId,
    clientName: mission.clientName,
    projectName: mission.projectName,
    teamContext: mission.teamContext,
    ownerName: mission.ownerName,
    keptApartFrom: [],
    twinId: null,
  },
})

/** Experiences of a master CV in their order, and the missions still to start. */
export const loadCareer = async (
  manager: EntityManager,
  cv: Pick<MasterCv, 'id' | 'consultantId'>,
): Promise<{ entries: CvEntry[]; upcoming: UpcomingMission[] }> => {
  const typed = await manager.getRepository(CvExperienceRow).find({
    where: { cvId: cv.id },
    order: { position: 'ASC' },
    relations: { skills: true, client: true },
  })
  const sheets = await loadSheetMissions(manager, [cv.consultantId])
  const started = await withSkills(
    manager,
    MISSION_SKILLS,
    sheets.filter(({ status }) => status !== 'upcoming'),
  )
  const traces = started.map(traceOfSheet)
  return {
    entries: arrangeEntries([
      ...typed.map((row) => typedEntry(row, traces)),
      ...started.map(sheetEntry),
    ]),
    upcoming: sheets
      .filter(({ status }) => status === 'upcoming')
      .map(({ clientName, projectName, role, startOn }) => ({
        clientName,
        projectName,
        role,
        startOn,
      })),
  }
}

/** Locks the master CV of a consultant: the first lock of every write on a mission, as a save of the CV takes it first too. */
export const lockCvOf = async (manager: EntityManager, consultantId: string): Promise<void> => {
  await manager.findOne(MasterCv, {
    select: { id: true },
    where: { consultantId },
    lock: { mode: 'pessimistic_write' },
  })
}

/** Refuses a client of the referential that a consultant picks while it is unknown or archived; one already on the CV stays. */
const assertClientsUsable = async (
  manager: EntityManager,
  missions: (CvMissionInput | null)[],
  stored: CvExperienceRow[],
): Promise<void> => {
  const kept = new Set(stored.map((row) => row.clientId))
  const picked = new Set(
    missions.flatMap((mission) =>
      mission && !mission.linked && mission.clientId && !kept.has(mission.clientId)
        ? [mission.clientId]
        : [],
    ),
  )
  for (const id of picked) {
    if (!(await isClientActive(manager, id))) throw new ClientInvalidReferenceError('client_id')
  }
}

/** Saves what the consultant may write of the missions of the commercial: their texts, their skills and their place. Those left unchanged are not written. */
const saveSheetMissions = async (
  manager: EntityManager,
  consultantId: string,
  { experiences }: CvContent,
  missions: (CvMissionInput | null)[],
  skillIdsOf: (names: string[]) => string[],
): Promise<void> => {
  const sent = experiences.flatMap((experience, cvPosition) => {
    const mission = missions[cvPosition]
    return mission?.linked && mission.id
      ? [{ id: mission.id, mission, experience, cvPosition }]
      : []
  })
  if (sent.length === 0) return
  const rows = await manager.find(Mission, {
    select: { id: true, teamContext: true, achievements: true, cvPosition: true },
    where: { id: In(sent.map(({ id }) => id)), consultantId },
  })
  const links = await manager.find(MissionSkill, {
    where: { missionId: In(rows.map(({ id }) => id)) },
    order: { position: 'ASC' },
  })
  for (const { id, mission, experience, cvPosition } of sent) {
    const row = rows.find((stored) => stored.id === id)
    // Someone else's mission, or one deleted meanwhile.
    if (!row) continue
    const { teamContext } = mission
    const achievements = experience.description
    if (
      row.teamContext !== teamContext ||
      row.achievements !== achievements ||
      row.cvPosition !== cvPosition
    ) {
      await manager.update(Mission, { id }, { teamContext, achievements, cvPosition })
    }
    const skillIds = skillIdsOf(experience.skills)
    const stored = links.filter(({ missionId }) => missionId === id).map(({ skillId }) => skillId)
    if (stored.join() !== skillIds.join()) {
      await replaceSkills(manager, MISSION_SKILLS, id, skillIds)
    }
  }
}

/** Replaces the experiences of a master CV; a mission of the commercial left out stays on it. */
export const saveCareer = async (
  manager: EntityManager,
  cv: Pick<MasterCv, 'id' | 'consultantId'>,
  content: CvContent,
  missions: (CvMissionInput | null)[],
  skillIdsOf: (names: string[]) => string[],
): Promise<void> => {
  const stored = await manager.findBy(CvExperienceRow, { cvId: cv.id })
  await assertClientsUsable(manager, missions, stored)
  await saveSheetMissions(manager, cv.consultantId, content, missions, skillIdsOf)
  await manager.delete(CvExperienceRow, { cvId: cv.id })
  const free = new Map(stored.map((row) => [row.id, row]))
  // Identifiers are chosen here, so the skills of each experience are linked without reading them back.
  const typed = content.experiences.flatMap((experience, position) => {
    const mission = missions[position]
    if (mission?.linked) return []
    // Its identifier and the decision of the commercial outlive the save.
    const former = free.get(mission?.id ?? '')
    if (former) free.delete(former.id)
    return [
      {
        row: {
          id: former?.id ?? randomUUID(),
          cvId: cv.id,
          kind: experience.kind,
          contract: experience.contract ?? null,
          company: mission?.clientId ? null : experience.company,
          clientId: mission?.clientId ?? null,
          projectName: mission?.projectName ?? null,
          teamContext: mission?.teamContext ?? null,
          keptApartFrom: mission?.keptApartFrom ?? [],
          dismissedAt: former?.dismissedAt ?? null,
          titleFr: experience.title,
          startDate: experience.startDate,
          endDate: experience.endDate,
          descriptionFr: experience.description || null,
          position,
        },
        skillIds: skillIdsOf(experience.skills),
      },
    ]
  })
  // TypeORM refuses an empty insert.
  if (typed.length === 0) return
  await manager.insert(
    CvExperienceRow,
    typed.map(({ row }) => row),
  )
  const links = typed.flatMap(({ row, skillIds }) =>
    skillIds.map((skillId) => ({ experience_id: row.id, skill_id: skillId })),
  )
  if (links.length === 0) return
  await manager
    .createQueryBuilder()
    .insert()
    .into('cv_experience_skill', ['experience_id', 'skill_id'])
    .values(links)
    .execute()
}
