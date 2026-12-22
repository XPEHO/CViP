/** Ordered links between an item (project, mission) and the skills of the referential. */
import type { EntityManager, EntityTarget } from 'typeorm'
import { MissionSkill } from '../entities/Mission.ts'
import { ProjectSkill } from '../entities/Project.ts'
import { Skill } from '../entities/Skill.ts'

/** Link table and the property holding the identifier of its item. */
interface SkillLink {
  entity: EntityTarget<ProjectSkill | MissionSkill>
  owner: 'projectId' | 'missionId'
  /** Names in the database, for the raw SQL of the merges. */
  table: string
  ownerColumn: string
}

/** Technical context of the projects. */
export const PROJECT_SKILLS: SkillLink = {
  entity: ProjectSkill,
  owner: 'projectId',
  table: 'project_skill',
  ownerColumn: 'project_id',
}

/** Technical environment of the missions. */
export const MISSION_SKILLS: SkillLink = {
  entity: MissionSkill,
  owner: 'missionId',
  table: 'mission_skill',
  ownerColumn: 'mission_id',
}

/** Names of the skills of each item, in their order; an item without skills is absent. */
export const findSkillNames = async (
  manager: EntityManager,
  { entity, owner }: SkillLink,
  ids: string[],
): Promise<Map<string, string[]>> => {
  const names = new Map<string, string[]>()
  if (ids.length === 0) return names
  const rows = await manager
    .createQueryBuilder()
    .select(`l.${owner}`, 'id')
    .addSelect('s.name', 'name')
    .from(entity, 'l')
    .innerJoin(Skill, 's', 's.id = l.skillId')
    .where(`l.${owner} IN (:...ids)`, { ids })
    .orderBy('l.position')
    .addOrderBy('lower(s.name)')
    .getRawMany<{ id: string; name: string }>()
  for (const { id, name } of rows) names.set(id, [...(names.get(id) ?? []), name])
  return names
}

/** Rows read, each with the names of its skills. */
export const withSkills = async <T extends { id: string }>(
  manager: EntityManager,
  link: SkillLink,
  rows: T[],
): Promise<(T & { skills: string[] })[]> => {
  const names = await findSkillNames(
    manager,
    link,
    rows.map((row) => row.id),
  )
  return rows.map((row) => ({ ...row, skills: names.get(row.id) ?? [] }))
}

/** Replaces the skills of an item, in the order given. */
export const replaceSkills = async (
  manager: EntityManager,
  { entity, owner }: SkillLink,
  id: string,
  skillIds: string[],
): Promise<void> => {
  await manager.delete(entity, { [owner]: id })
  if (skillIds.length === 0) return
  await manager.insert(
    entity,
    skillIds.map((skillId, position) => ({ [owner]: id, skillId, position })),
  )
}

/** Moves the links of one table to the target skill; an item holding both keeps the target, at the best position. */
const moveLinksOf = async (
  manager: EntityManager,
  { table, ownerColumn: owner }: SkillLink,
  sourceId: string,
  targetId: string,
): Promise<void> => {
  await manager.query(
    `UPDATE ${table} t SET position = least(t.position, s.position)
     FROM ${table} s
     WHERE t.skill_id = $2 AND s.skill_id = $1 AND s.${owner} = t.${owner}`,
    [sourceId, targetId],
  )
  await manager.query(
    `DELETE FROM ${table} s USING ${table} t
     WHERE s.skill_id = $1 AND t.skill_id = $2 AND t.${owner} = s.${owner}`,
    [sourceId, targetId],
  )
  await manager.query(`UPDATE ${table} SET skill_id = $2 WHERE skill_id = $1`, [sourceId, targetId])
}

/** Moves every link of a merged skill, on projects and on missions, to its target. */
export const moveSkillLinks = async (
  manager: EntityManager,
  sourceId: string,
  targetId: string,
): Promise<void> => {
  // One after the other: a transaction holds a single connection, which runs one query at a time.
  await moveLinksOf(manager, PROJECT_SKILLS, sourceId, targetId)
  await moveLinksOf(manager, MISSION_SKILLS, sourceId, targetId)
}
