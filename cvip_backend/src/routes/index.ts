/** Referentials router (the `/api` prefix is stripped by the proxy; the session guard is mounted by the application). */
import { Router } from 'express'
import type { AppServices } from '../composition.ts'
import { createCertificationRouter } from './certification.routes.ts'
import { createSectorRouter } from './sector.routes.ts'
import { createSkillCategoryRouter } from './skill-category.routes.ts'
import { createSkillLevelRouter } from './skill-level.routes.ts'
import { createSkillRouter } from './skill.routes.ts'

/** Referentials router: any signed-in user reads them, HR and administrators write them. */
export const createReferentialsRouter = (services: AppServices): Router =>
  Router()
    .use('/skills', createSkillRouter(services.skills))
    .use('/skill-categories', createSkillCategoryRouter(services.skillCategories))
    .use('/skill-levels', createSkillLevelRouter(services.skillLevels))
    .use('/sectors', createSectorRouter(services.sectors))
    .use('/certifications', createCertificationRouter(services.certifications))
