/** Access to the consultants and their relational master CV, read and written as a whole document. */
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { CvContent } from 'cvip_cv_render/document'
import type { DataSource, EntityManager } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import {
  CvCertificationRow,
  CvEducationRow,
  CvExperienceRow,
  CvLanguageRow,
  CvSectorRow,
  CvSkillRow,
  MasterCv,
} from '../entities/MasterCv.ts'
import { Sector } from '../entities/Sector.ts'
import { Skill } from '../entities/Skill.ts'
import { SkillLevel } from '../entities/SkillLevel.ts'
import { escapeLike } from '../utils/validation.ts'

/** Consultant as listed for the commercial team. */
export interface ConsultantSummary {
  id: string
  firstName: string
  lastName: string
  jobTitle: string | null
  yearsOfExperience: number | null
  cvUpdatedAt: Date
  cvConfirmedAt: Date | null
  /** `false` once the consultant was deactivated. */
  active: boolean
  city: string | null
  /** Names of the skills of the master CV, in the order of the CV. */
  skills: string[]
}

/** Filter of the consultant list: a search text, and whether the deactivated consultants are listed too. */
export interface ConsultantFilter {
  q?: string
  includeInactive?: boolean
}

/** Master CV of a consultant, the dates of its last change and last confirmation, and whether the consultant is still active. */
export interface StoredCv {
  content: CvContent
  updatedAt: Date
  confirmedAt: Date | null
  consultantActive: boolean
  /** City of the consultant, apart from the CV. */
  city: string | null
}

/** Sector of the referential as a CV uses it. */
export interface SectorReference {
  id: string
  name: string
}

/** Referential identifiers of a CV to save, resolved by the service. */
export interface ResolvedReferences {
  skillIds: Map<string, string>
  sectorIds: string[]
}

/** Persistence operations of the master CVs. */
export interface CvRepository {
  /** Active consultants matching `q`; the deactivated ones too with `includeInactive`. */
  listConsultants: (filter: ConsultantFilter) => Promise<ConsultantSummary[]>
  /** Cities of the active consultants, each once and in order. */
  listCities: () => Promise<string[]>
  /** Writes the city of a consultant; `false` if there is none. */
  setCity: (consultantId: string, city: string | null) => Promise<boolean>
  load: (consultantId: string) => Promise<StoredCv | null>
  /** Replaces the content of the master CV last changed at `readAt`, if it differs; returns `'changed'` if it was changed since, `false` if the consultant has none. */
  save: (
    consultantId: string,
    content: CvContent,
    references: ResolvedReferences,
    readAt: Date,
  ) => Promise<boolean | 'changed'>
  /** Declares still accurate the master CV last changed at `updatedAt`; returns the date, `'changed'` if it was changed since, or `null` if the consultant has none. */
  confirm: (consultantId: string, updatedAt: Date) => Promise<Date | 'changed' | null>
  /** Sectors a consultant's CV may name, by lowercased name: the active ones and those already on it. */
  findSectors: (consultantId: string, names: string[]) => Promise<Map<string, SectorReference>>
}

/** Distinct identifiers of the named skills, skipping the names with no identifier. */
const knownSkillIds = (names: string[], skillIds: Map<string, string>): string[] =>
  [...new Set(names.map((name) => skillIds.get(name)))].filter(
    (id): id is string => id !== undefined,
  )

/** Rows of `cv_experience_skill` linking an experience to its skills. */
const skillLinks = (experienceId: string, skillIds: string[]) =>
  skillIds.map((skillId) => ({ experience_id: experienceId, skill_id: skillId }))

/** Master CV of a consultant as read through `manager`, or `null` if the consultant has none. */
const loadCv = async (manager: EntityManager, consultantId: string): Promise<StoredCv | null> => {
  // One query after the other: `manager` may be a transaction, whose single connection takes one at a time.
  const consultant = await manager.getRepository(Consultant).findOneBy({ id: consultantId })
  const cv = await manager.getRepository(MasterCv).findOneBy({ consultantId })
  if (!consultant || !cv) return null
  const byCv = { where: { cvId: cv.id }, order: { position: 'ASC' as const } }
  const skills = await manager
    .getRepository(CvSkillRow)
    .createQueryBuilder('cs')
    .innerJoin(Skill, 's', 's.id = cs.skill_id')
    .select([
      's.name AS name',
      's.category AS category',
      'cs.level_id AS level_id',
      'cs.years AS years',
    ])
    .addSelect(
      `ARRAY(SELECT m.id::text FROM skill m WHERE m.id = s.id OR m.merged_into_id = s.id ORDER BY m.id)`,
      'referential_ids',
    )
    .where('cs.cv_id = :cvId', { cvId: cv.id })
    .orderBy('cs.position')
    .getRawMany<{
      name: string
      category: string | null
      level_id: string | null
      years: number | null
      referential_ids: string[]
    }>()
  const levels = await manager.getRepository(SkillLevel).find()
  const languages = await manager.getRepository(CvLanguageRow).find(byCv)
  const sectors = await manager
    .getRepository(CvSectorRow)
    .createQueryBuilder('cs')
    .innerJoin(Sector, 's', 's.id = cs.sector_id')
    .select('s.name_fr', 'name')
    .where('cs.cv_id = :cvId', { cvId: cv.id })
    .orderBy('cs.position')
    .getRawMany<{ name: string }>()
  const education = await manager.getRepository(CvEducationRow).find(byCv)
  const certifications = await manager.getRepository(CvCertificationRow).find(byCv)
  const experiences = await manager
    .getRepository(CvExperienceRow)
    .find({ ...byCv, relations: { skills: true } })
  const levelRanks = new Map(levels.map((level) => [level.id, level.rank]))
  return {
    updatedAt: cv.updatedAt,
    confirmedAt: cv.confirmedAt,
    consultantActive: consultant.active,
    city: consultant.city,
    content: {
      firstName: consultant.firstName,
      lastName: consultant.lastName,
      jobTitle: cv.jobTitleFr ?? '',
      yearsOfExperience: cv.yearsOfExperience,
      photoUrl: null,
      summary: cv.summaryFr ?? '',
      aiExpertise: cv.aiExpertiseFr ?? '',
      skills: skills.map((s) => ({
        name: s.name,
        category: s.category,
        level: s.level_id ? (levelRanks.get(s.level_id) ?? null) : null,
        years: s.years,
        referentialIds: s.referential_ids,
      })),
      languages: languages.map((l) => ({ code: l.languageCode, level: l.level })),
      education: education.map((e) => ({ degree: e.degreeFr, school: e.school, year: e.year })),
      certifications: certifications.map((c) => ({
        title: c.title,
        organization: c.organization,
        obtainedOn: c.obtainedOn,
        expiresOn: c.expiresOn,
      })),
      experiences: experiences.map((e) => ({
        kind: e.kind,
        // Left out rather than `null`: the contents stored by the versions have no such key.
        ...(e.contract ? { contract: e.contract } : {}),
        company: e.company,
        title: e.titleFr,
        startDate: e.startDate,
        endDate: e.endDate,
        description: e.descriptionFr ?? '',
        skills: e.skills.map((s) => s.name),
      })),
      sectors: sectors.map((s) => s.name),
      interests: cv.interestsFr ?? '',
    },
  }
}

/** Content of a CV as two states of it compare: the skills of an experience have no order. */
const comparable = (cv: StoredCv | null) =>
  cv && {
    ...cv.content,
    experiences: cv.content.experiences.map((e) => ({
      ...e,
      skills: [...e.skills].sort((a, b) => a.localeCompare(b)),
    })),
  }

/** Thrown to roll back the transaction of a save that left the CV as it was. */
class UnchangedCvError extends Error {}

// Rolled back rather than skipped: the triggers move the date of the CV on any write. `loadCv` must
// read everything `write` persists, otherwise a change of the unread part alone would be rolled back.
/** Runs `write` on the master CV last changed at `readAt`, keeping it only if the CV changed; returns `'changed'` if it was changed since, `false` if there is none. */
const writeIfChanged = async (
  dataSource: DataSource,
  consultantId: string,
  readAt: Date,
  write: (manager: EntityManager, cvId: string) => Promise<void>,
): Promise<boolean | 'changed'> => {
  try {
    return await dataSource.transaction(async (manager) => {
      // Locked: a concurrent save would otherwise slip between the two reads that are compared.
      const cv = await manager.findOne(MasterCv, {
        where: { consultantId },
        lock: { mode: 'pessimistic_write' },
      })
      if (!cv) return false
      // Both to the millisecond: the caller got the date as JSON, which drops the microseconds.
      if (cv.updatedAt.getTime() !== readAt.getTime()) return 'changed'
      const before = comparable(await loadCv(manager, consultantId))
      await write(manager, cv.id)
      if (isDeepStrictEqual(comparable(await loadCv(manager, consultantId)), before))
        throw new UnchangedCvError()
      return true
    })
  } catch (error) {
    if (error instanceof UnchangedCvError) return true
    throw error
  }
}

/** Creates the master CV repository. */
export const createCvRepository = (dataSource: DataSource): CvRepository => ({
  listConsultants: async ({ q, includeInactive }) => {
    const query = dataSource
      .getRepository(Consultant)
      .createQueryBuilder('c')
      .innerJoin(MasterCv, 'cv', 'cv.consultant_id = c.id')
      .select([
        'c.id AS id',
        'c.first_name AS first_name',
        'c.last_name AS last_name',
        'c.active AS active',
        'c.city AS city',
      ])
      .addSelect([
        'cv.id AS cv_id',
        'cv.job_title_fr AS job_title',
        'cv.years_of_experience AS years_of_experience',
        'cv.updated_at AS cv_updated_at',
        'cv.confirmed_at AS cv_confirmed_at',
      ])
      .orderBy('c.last_name')
      .addOrderBy('c.first_name')
    if (!includeInactive) query.where('c.active')
    if (q) {
      const like = `%${escapeLike(q)}%`
      query.andWhere(
        `(c.first_name || ' ' || c.last_name ILIKE :like OR c.last_name || ' ' || c.first_name ILIKE :like
          OR EXISTS (SELECT 1 FROM cv_skill cs JOIN skill s ON s.id = cs.skill_id
                     WHERE cs.cv_id = cv.id AND s.name ILIKE :like))`,
        { like },
      )
    }
    const rows: {
      id: string
      cv_id: string
      first_name: string
      last_name: string
      active: boolean
      city: string | null
      job_title: string | null
      years_of_experience: number | null
      cv_updated_at: Date
      cv_confirmed_at: Date | null
    }[] = await query.getRawMany()
    // One query for the skills of every listed CV, rather than one per consultant.
    const skillRows: { cv_id: string; name: string }[] = rows.length
      ? await dataSource
          .getRepository(CvSkillRow)
          .createQueryBuilder('cs')
          .innerJoin(Skill, 's', 's.id = cs.skill_id')
          .select(['cs.cv_id AS cv_id', 's.name AS name'])
          .where('cs.cv_id IN (:...cvIds)', { cvIds: rows.map((row) => row.cv_id) })
          .orderBy('cs.position')
          .getRawMany()
      : []
    const skillsByCv = new Map<string, string[]>()
    for (const { cv_id, name } of skillRows) {
      const names = skillsByCv.get(cv_id)
      if (names) names.push(name)
      else skillsByCv.set(cv_id, [name])
    }
    return rows.map((row) => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
      jobTitle: row.job_title,
      yearsOfExperience: row.years_of_experience,
      cvUpdatedAt: row.cv_updated_at,
      cvConfirmedAt: row.cv_confirmed_at,
      active: row.active,
      city: row.city,
      skills: skillsByCv.get(row.cv_id) ?? [],
    }))
  },

  listCities: async () => {
    const rows: { city: string }[] = await dataSource
      .getRepository(Consultant)
      .createQueryBuilder('c')
      .select('c.city', 'city')
      .distinct()
      .where('c.active AND c.city IS NOT NULL')
      .orderBy('city')
      .getRawMany()
    return rows.map(({ city }) => city)
  },

  setCity: async (consultantId, city) => {
    const { affected } = await dataSource
      .getRepository(Consultant)
      .update({ id: consultantId }, { city })
    return affected === 1
  },

  // One snapshot for all the queries: a save committing between two of them would mix two states.
  load: (consultantId) =>
    dataSource.transaction('REPEATABLE READ', (manager) => loadCv(manager, consultantId)),

  save: (consultantId, content, { skillIds, sectorIds }, readAt) =>
    writeIfChanged(dataSource, consultantId, readAt, async (manager, cvId) => {
      await manager.update(
        MasterCv,
        { id: cvId },
        {
          jobTitleFr: content.jobTitle || null,
          yearsOfExperience: content.yearsOfExperience,
          summaryFr: content.summary || null,
          aiExpertiseFr: content.aiExpertise || null,
          interestsFr: content.interests || null,
        },
      )
      for (const entity of [
        CvSkillRow,
        CvLanguageRow,
        CvSectorRow,
        CvEducationRow,
        CvCertificationRow,
        CvExperienceRow,
      ]) {
        await manager.delete(entity, { cvId })
      }
      /** Inserts the rows of a section; TypeORM refuses an empty insert. */
      const insertAll = async <E extends object>(entity: new () => E, rows: object[]) => {
        if (rows.length > 0) await manager.insert(entity, rows as never)
      }
      const levels = new Map(
        (await manager.find(SkillLevel)).map((level) => [level.rank, level.id]),
      )
      const uniqueSkills = [
        ...new Map(content.skills.map((s) => [skillIds.get(s.name), s])).values(),
      ]
      await insertAll(
        CvSkillRow,
        uniqueSkills.map((skill, position) => ({
          cvId,
          skillId: skillIds.get(skill.name),
          levelId: skill.level === null ? null : (levels.get(skill.level) ?? null),
          years: skill.years,
          position,
        })),
      )
      await insertAll(
        CvLanguageRow,
        content.languages.map((language, position) => ({
          cvId,
          languageCode: language.code,
          level: language.level,
          position,
        })),
      )
      await insertAll(
        CvSectorRow,
        sectorIds.map((sectorId, position) => ({ cvId, sectorId, position })),
      )
      await insertAll(
        CvEducationRow,
        content.education.map((education, position) => ({
          cvId,
          degreeFr: education.degree,
          school: education.school,
          year: education.year,
          position,
        })),
      )
      await insertAll(
        CvCertificationRow,
        content.certifications.map((certification, position) => ({
          cvId,
          ...certification,
          position,
        })),
      )
      // Identifiers are chosen here, so the skills of each experience are linked without reading them back.
      const experiences = content.experiences.map((experience, position) => ({
        row: {
          id: randomUUID(),
          cvId,
          kind: experience.kind,
          contract: experience.contract ?? null,
          company: experience.company,
          titleFr: experience.title,
          startDate: experience.startDate,
          endDate: experience.endDate,
          descriptionFr: experience.description || null,
          position,
        },
        skillIds: knownSkillIds(experience.skills, skillIds),
      }))
      await insertAll(
        CvExperienceRow,
        experiences.map(({ row }) => row),
      )
      const links = experiences.flatMap(({ row, skillIds: ids }) => skillLinks(row.id, ids))
      if (links.length > 0) {
        await manager
          .createQueryBuilder()
          .insert()
          .into('cv_experience_skill', ['experience_id', 'skill_id'])
          .values(links)
          .execute()
      }
    }),

  confirm: async (consultantId, updatedAt) => {
    const { raw } = await dataSource
      .createQueryBuilder()
      .update(MasterCv)
      .set({ confirmedAt: () => 'clock_timestamp()' })
      .where('consultant_id = :consultantId', { consultantId })
      // Checked by the update itself, so a save committing meanwhile is seen. To the millisecond:
      // the caller got the date as JSON, which drops the microseconds of the column.
      .andWhere("date_trunc('milliseconds', updated_at) = :updatedAt", { updatedAt })
      .returning('confirmed_at')
      .execute()
    const [confirmed] = raw as { confirmed_at: Date }[]
    if (confirmed) return confirmed.confirmed_at
    const exists = await dataSource.getRepository(MasterCv).existsBy({ consultantId })
    return exists ? 'changed' : null
  },

  findSectors: async (consultantId, names) => {
    if (names.length === 0) return new Map()
    const sectors = await dataSource
      .getRepository(Sector)
      .createQueryBuilder('s')
      .where('lower(s.name_fr) IN (:...names)', { names: names.map((n) => n.toLowerCase()) })
      .andWhere(
        `(s.active OR EXISTS (
            SELECT 1 FROM cv_sector cs JOIN master_cv cv ON cv.id = cs.cv_id
            WHERE cs.sector_id = s.id AND cv.consultant_id = :consultantId))`,
        { consultantId },
      )
      .getMany()
    return new Map(sectors.map((s) => [s.nameFr.toLowerCase(), { id: s.id, name: s.nameFr }]))
  },
})
