/** Skill routes (`/skills`): wires the shared skill service and the controller. */
import { createSkillController } from '../controllers/skill.controller.ts'
import type { SkillService } from '../services/skill.service.ts'
import { createReferentialRouter } from './referential.routes.ts'

/** Skill router. */
export const createSkillRouter = (service: SkillService) => {
  const controller = createSkillController(service)
  return createReferentialRouter(controller, (router) => {
    router.post('/resolve', controller.handleResolveSkill)
  })
}
