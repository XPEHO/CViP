/** Access to the consultants and their relational master CV, read and written as a whole document. */
import { randomUUID } from 'node:crypto'
import type { CvContent } from 'cvip_cv_render/document'
import type { DataSource } from 'typeorm'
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
  cvUpdatedAt: Date
  /** `false` once the consultant was deactivated. */
  active: boolean
  /** Names of the skills of the master CV, in the order of the CV. */
  skills: string[]
}

/** Filter of the consultant list: a search text, and whether the deactivated consultants are listed too. */
export interface ConsultantFilter {
  q?: string
  includeInactive?: boolean
}

/** Master CV of a consultant and the date of its last change. */
export interface StoredCv {
  content: CvContent
  updatedAt: Date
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
  load: (consultantId: string) => Promise<StoredCv | null>
  /** Replaces the whole content of the master CV; returns `false` if the consultant has none. */
  save: (
    consultantId: string,
    content: CvContent,
    references: ResolvedReferences,
  ) => Promise<boolean>
  findSectorIds: (names: string[]) => Promise<Map<string, string>>
}

/** Distinct identifiers of the named skills, skipping the names with no identifier. */
const knownSkillIds = (names: string[], skillIds: Map<string, string>): string[] =>
  [...new Set(names.map((name) => skillIds.get(name)))].filter(
    (id): id is string => id !== undefined,
  )

/** Rows of `cv_experience_skill` linking an experience to its skills. */
const skillLinks = (experienceId: string, skillIds: string[]) =>
  skillIds.map((skillId) => ({ experience_id: experienceId, skill_id: skillId }))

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
      ])
      .addSelect([
        'cv.id AS cv_id',
        'cv.job_title_fr AS job_title',
        'cv.updated_at AS cv_updated_at',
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
      job_title: string | null
      cv_updated_at: Date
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
      cvUpdatedAt: row.cv_updated_at,
      active: row.active,
      skills: skillsByCv.get(row.cv_id) ?? [],
    }))
  },

  load: async (consultantId) => {
    const [consultant, cv] = await Promise.all([
      dataSource.getRepository(Consultant).findOneBy({ id: consultantId }),
      dataSource.getRepository(MasterCv).findOneBy({ consultantId }),
    ])
    if (!consultant || !cv) return null
    const byCv = { where: { cvId: cv.id }, order: { position: 'ASC' as const } }
    // The sections and their referential names are read together: a skill, level or sector name
    // comes from a join, so the whole document takes a single round of queries.
    const [skills, levels, languages, sectors, education, certifications, experiences] =
      await Promise.all([
        dataSource
          .getRepository(CvSkillRow)
          .createQueryBuilder('cs')
          .innerJoin(Skill, 's', 's.id = cs.skill_id')
          .select([
            's.name AS name',
            's.category AS category',
            'cs.level_id AS level_id',
            'cs.years AS years',
          ])
          .where('cs.cv_id = :cvId', { cvId: cv.id })
          .orderBy('cs.position')
          .getRawMany<{
            name: string
            category: string | null
            level_id: string | null
            years: number | null
          }>(),
        dataSource.getRepository(SkillLevel).find(),
        dataSource.getRepository(CvLanguageRow).find(byCv),
        dataSource
          .getRepository(CvSectorRow)
          .createQueryBuilder('cs')
          .innerJoin(Sector, 's', 's.id = cs.sector_id')
          .select('s.name_fr', 'name')
          .where('cs.cv_id = :cvId', { cvId: cv.id })
          .orderBy('cs.position')
          .getRawMany<{ name: string }>(),
        dataSource.getRepository(CvEducationRow).find(byCv),
        dataSource.getRepository(CvCertificationRow).find(byCv),
        dataSource.getRepository(CvExperienceRow).find({ ...byCv, relations: { skills: true } }),
      ])
    const levelRanks = new Map(levels.map((level) => [level.id, level.rank]))
    return {
      updatedAt: cv.updatedAt,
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
  },

  save: (consultantId, content, { skillIds, sectorIds }) =>
    dataSource.transaction(async (manager) => {
      const cv = await manager.findOneBy(MasterCv, { consultantId })
      if (!cv) return false
      const cvId = cv.id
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
      await Promise.all(
        [
          CvSkillRow,
          CvLanguageRow,
          CvSectorRow,
          CvEducationRow,
          CvCertificationRow,
          CvExperienceRow,
        ].map((entity) => manager.delete(entity, { cvId })),
      )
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
        [...new Map(content.languages.map((l) => [l.code, l])).values()].map(
          (language, position) => ({
            cvId,
            languageCode: language.code,
            level: language.level,
            position,
          }),
        ),
      )
      await insertAll(
        CvSectorRow,
        [...new Set(sectorIds)].map((sectorId, position) => ({ cvId, sectorId, position })),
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
      return true
    }),

  findSectorIds: async (names) => {
    if (names.length === 0) return new Map()
    const sectors = await dataSource
      .getRepository(Sector)
      .createQueryBuilder('s')
      .where('lower(s.name_fr) IN (:...names)', { names: names.map((n) => n.toLowerCase()) })
      .andWhere('s.active')
      .getMany()
    return new Map(sectors.map((s) => [s.nameFr.toLowerCase(), s.id]))
  },
})
