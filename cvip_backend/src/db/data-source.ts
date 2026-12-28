/** TypeORM data source: the schema is managed only by the SQL migrations. */
import 'reflect-metadata'
import { DataSource } from 'typeorm'
import type { EntityManager } from 'typeorm'
import { config } from '../config/env.ts'
import { AccessRequest } from '../entities/AccessRequest.ts'
import { AppSetting } from '../entities/AppSetting.ts'
import { Certification } from '../entities/Certification.ts'
import { Client, ClientContact } from '../entities/Client.ts'
import { Consultant } from '../entities/Consultant.ts'
import { CvVersion } from '../entities/CvVersion.ts'
import {
  CvCertificationRow,
  CvEducationRow,
  CvExperienceRow,
  CvLanguageRow,
  CvSectorRow,
  CvSkillRow,
  MasterCv,
} from '../entities/MasterCv.ts'
import { LoginAttempt, ShareAttempt } from '../entities/PasswordAttempt.ts'
import { Mission, MissionSkill } from '../entities/Mission.ts'
import { Project, ProjectSkill } from '../entities/Project.ts'
import { Sector } from '../entities/Sector.ts'
import { ShareLink, ShareRecipient, ShareView } from '../entities/Share.ts'
import { Skill } from '../entities/Skill.ts'
import { SkillCategory } from '../entities/SkillCategory.ts'
import { SkillLevel } from '../entities/SkillLevel.ts'
import { User } from '../entities/User.ts'

/** Single PostgreSQL connection; `synchronize` stays `false`, the migrations are the source of truth. */
export const AppDataSource = new DataSource({
  type: 'postgres',
  url: config.databaseUrl,
  synchronize: false,
  logging: false,
  entities: [
    Skill,
    SkillLevel,
    SkillCategory,
    Sector,
    Certification,
    Client,
    ClientContact,
    Project,
    ProjectSkill,
    Mission,
    MissionSkill,
    User,
    Consultant,
    MasterCv,
    CvSkillRow,
    CvLanguageRow,
    CvSectorRow,
    CvEducationRow,
    CvCertificationRow,
    CvExperienceRow,
    CvVersion,
    ShareLink,
    ShareRecipient,
    ShareView,
    LoginAttempt,
    ShareAttempt,
    AccessRequest,
    AppSetting,
  ],
})

/** Runs `fn` in a transaction, committed if it succeeds and rolled back if it throws. */
export const withTransaction = <T>(fn: (manager: EntityManager) => Promise<T>): Promise<T> =>
  AppDataSource.transaction(fn)
