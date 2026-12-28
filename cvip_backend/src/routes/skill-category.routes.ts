/** Skill category routes (`/skill-categories`): read by any signed-in user, written like the other referentials. */
import { Router } from 'express'
import { createSkillCategoryController } from '../controllers/skill-category.controller.ts'
import type { SkillCategoryService } from '../services/skill-category.service.ts'
import { requireReferentialWriter } from './referential.routes.ts'

/** Category router. */
export const createSkillCategoryRouter = (service: SkillCategoryService): Router => {
  const controller = createSkillCategoryController(service)
  return Router()
    .get('/', controller.handleList)
    .post('/', requireReferentialWriter, controller.handleCreate)
    .put('/order', requireReferentialWriter, controller.handleReorder)
    .patch('/:id', requireReferentialWriter, controller.handleUpdate)
    .post('/:id/merge', requireReferentialWriter, controller.handleMerge)
    .delete('/:id', requireReferentialWriter, controller.handleRemove)
}
