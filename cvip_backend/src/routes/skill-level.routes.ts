/** Scale level routes (`/skill-levels`): wires the service and the controller. */
import { createSkillLevelController } from '../controllers/skill-level.controller.ts'
import type { SkillLevelService } from '../services/skill-level.service.ts'
import { createReferentialRouter, requireReferentialWriter } from './referential.routes.ts'

/** Level router. */
export const createSkillLevelRouter = (service: SkillLevelService) => {
  const controller = createSkillLevelController(service)
  return createReferentialRouter(controller, (router) => {
    router.put('/order', requireReferentialWriter, controller.handleReorderSkillLevels)
  })
}
