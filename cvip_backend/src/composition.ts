/** Services of the application, built from a data source, the secrets and the renderer: `createApp` and the scripts receive them. */
import type { AuthUser } from './services/auth.service.ts'
import { DEFAULT_LAYOUT } from 'cvip_cv_render/document'
import type { DataSource } from 'typeorm'
import { config } from './config/env.ts'
import type { Certification } from './entities/Certification.ts'
import type { Sector } from './entities/Sector.ts'
import { createCertificationRepository } from './repositories/certification.repository.ts'
import { createClientRepository } from './repositories/client.repository.ts'
import { createCvRepository } from './repositories/cv.repository.ts'
import { createDeclaredMissionRepository } from './repositories/declared-mission.repository.ts'
import { createMissionRepository } from './repositories/mission.repository.ts'
import { createProjectRepository } from './repositories/project.repository.ts'
import { createSectorRepository } from './repositories/sector.repository.ts'
import { createSettingRepository } from './repositories/setting.repository.ts'
import { createShareRepository } from './repositories/share.repository.ts'
import { createSkillCategoryRepository } from './repositories/skill-category.repository.ts'
import { createSkillLevelRepository } from './repositories/skill-level.repository.ts'
import { createSkillRepository } from './repositories/skill.repository.ts'
import { createUserRepository } from './repositories/user.repository.ts'
import { createVersionRepository } from './repositories/version.repository.ts'
import { createAuthService } from './services/auth.service.ts'
import type { AuthService } from './services/auth.service.ts'
import { createClientService } from './services/client.service.ts'
import type { ClientService } from './services/client.service.ts'
import { createCvService } from './services/cv.service.ts'
import type { CvRendering, CvService } from './services/cv.service.ts'
import { createDeclaredMissionService } from './services/declared-mission.service.ts'
import type { DeclaredMissionService } from './services/declared-mission.service.ts'
import { createMissionService } from './services/mission.service.ts'
import type { MissionService } from './services/mission.service.ts'
import { createProjectService } from './services/project.service.ts'
import type { ProjectService } from './services/project.service.ts'
import { createMergeableReferentialService } from './services/referential.service.ts'
import type { MergeableReferentialService } from './services/referential.service.ts'
import { createSettingService } from './services/setting.service.ts'
import type { SettingService } from './services/setting.service.ts'
import { createShareService } from './services/share.service.ts'
import type { ShareRendering, ShareService } from './services/share.service.ts'
import { createSkillCategoryService } from './services/skill-category.service.ts'
import type { SkillCategoryService } from './services/skill-category.service.ts'
import { createSkillLevelService } from './services/skill-level.service.ts'
import type { SkillLevelService } from './services/skill-level.service.ts'
import { createSkillService } from './services/skill.service.ts'
import type { SkillService } from './services/skill.service.ts'
import {
  expiryOf,
  fingerprint,
  generatePassword,
  generateUrlToken,
  hashPassword,
  passwordWeaknesses,
  readPayload,
  signPayload,
  spendPasswordCheck,
  verifyPassword,
} from './utils/secrets.ts'

/** CV renderer, loaded on first use: the API starts without its PDF engine. */
let renderer: Promise<typeof import('cvip_cv_render')> | undefined
/** Loaded CV renderer. */
const loadRenderer = () => (renderer ??= import('cvip_cv_render'))

/** Services the routes are wired to; tests may pass fakes to `createApp`. */
export interface AppServices {
  auth: AuthService
  skills: SkillService
  skillCategories: SkillCategoryService
  skillLevels: SkillLevelService
  sectors: MergeableReferentialService<Sector>
  certifications: MergeableReferentialService<Certification>
  cv: CvService
  shares: ShareService
  clients: ClientService
  projects: ProjectService
  missions: MissionService
  declaredMissions: DeclaredMissionService
  settings: SettingService
  /** Rejects when the database does not answer. */
  pingDatabase: () => Promise<unknown>
}

/** Rendering of a CV, the same for the application and for the shared links; the renderer is loaded on first use. */
const cvRendering: Pick<ShareRendering & CvRendering, 'page' | 'pdf'> = {
  page: async (document, options) => (await loadRenderer()).renderCvPage(document, options),
  pdf: async (document, options) => (await loadRenderer()).renderCvPdf(document, options),
}

/** Builds every service of the application on a data source. */
export const createServices = (dataSource: DataSource): AppServices => {
  const users = createUserRepository(dataSource)
  const auth = createAuthService(users, {
    hashPassword,
    verifyPassword,
    spendPasswordCheck,
    generatePassword: () => generatePassword(),
    passwordWeaknesses,
    signSession: (payload) => signPayload(payload, config.sessionDuration),
    readSession: (token) => {
      const payload = readPayload(token)
      return typeof payload?.sub === 'string' && typeof payload.sv === 'number'
        ? { sub: payload.sub, sv: payload.sv }
        : null
    },
  })
  const skills = createSkillService(createSkillRepository(dataSource))
  const versions = createVersionRepository(dataSource)
  const cv = createCvService(createCvRepository(dataSource), versions, {
    // A skill typed in a CV is resolved (or created) in the referential.
    resolveSkill: async (name, author) => (await skills.resolve(name, author)).skill.id,
    rendering: {
      defaultLayout: DEFAULT_LAYOUT,
      ...cvRendering,
    },
  })
  const shares = createShareService(createShareRepository(dataSource), versions, {
    rendering: {
      ...cvRendering,
      passwordPage: async (options) => (await loadRenderer()).renderPasswordPage(options),
      requestPage: async (options) => (await loadRenderer()).renderRequestPage(options),
      messagePage: async (options) => (await loadRenderer()).renderMessagePage(options),
    },
    crypto: {
      generateToken: generateUrlToken,
      generatePassword: () => generatePassword(12),
      fingerprint,
      hashPassword,
      verifyPassword,
      signDevice: (recipientId) => {
        const token = signPayload({ rid: recipientId }, config.shareDeviceDuration)
        return { token, expiresAt: expiryOf(token) }
      },
      readDevice: (token) => {
        const rid = readPayload(token)?.rid
        return typeof rid === 'string' ? rid : null
      },
    },
  })
  /** Skills of the names typed on a project, each once (two names may be merged into one skill). */
  const resolveSkills = async (names: string[], author: AuthUser) => {
    const keys = names.map((name) => name.toLowerCase())
    // Resolved in parallel, two spellings of a new skill would compete: the first one typed is kept.
    const spellings = names.filter((_, i) => keys.indexOf(keys[i] ?? '') === i)
    const resolved = await Promise.all(spellings.map((name) => skills.resolve(name, author)))
    return [...new Set(resolved.map(({ skill }) => skill.id))]
  }
  const missionRepository = createMissionRepository(dataSource)
  const projects = createProjectService(
    createProjectRepository(dataSource),
    missionRepository,
    resolveSkills,
  )
  return {
    auth,
    skills,
    skillCategories: createSkillCategoryService(createSkillCategoryRepository(dataSource)),
    skillLevels: createSkillLevelService(createSkillLevelRepository(dataSource)),
    sectors: createMergeableReferentialService(createSectorRepository(dataSource)),
    certifications: createMergeableReferentialService(createCertificationRepository(dataSource)),
    cv,
    shares,
    clients: createClientService(createClientRepository(dataSource), users),
    projects,
    missions: createMissionService(missionRepository, projects),
    declaredMissions: createDeclaredMissionService(
      createDeclaredMissionRepository(dataSource),
      projects,
    ),
    settings: createSettingService(createSettingRepository(dataSource)),
    pingDatabase: () => dataSource.query('SELECT 1'),
  }
}
