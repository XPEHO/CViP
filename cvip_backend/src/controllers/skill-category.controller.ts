/** HTTP handlers of the skill categories. */
import { getBody, getId, getMergeTarget, getOrderIds, toResponse } from '../mappers/http.mapper.ts'
import type { CategoryValues } from '../repositories/skill-category.repository.ts'
import type { SkillCategoryService } from '../services/skill-category.service.ts'
import type { FieldSpecs } from '../utils/validation.ts'
import { withReferentialErrors } from './referential.controller.ts'

/** Fields of the JSON body of a category. */
export const SKILL_CATEGORY_FIELDS = {
  name: { type: 'name', required: true, max: 100 },
  name_en: { type: 'text', max: 100 },
} satisfies FieldSpecs

/** Creates the HTTP handlers of the categories. */
export const createSkillCategoryController = (service: SkillCategoryService) => {
  const domain = 'SKILL_CATEGORY'
  return {
    handleList: withReferentialErrors(domain, async (_req, res) => {
      res.json((await service.list()).map(toResponse))
    }),
    handleCreate: withReferentialErrors(domain, async (req, res) => {
      const values = getBody(req, SKILL_CATEGORY_FIELDS) as unknown as CategoryValues
      res.status(201).json(toResponse(await service.create(values)))
    }),
    handleUpdate: withReferentialErrors(domain, async (req, res) => {
      const values = getBody(req, SKILL_CATEGORY_FIELDS, { partial: true })
      res.json(toResponse(await service.update(getId(req), values as Partial<CategoryValues>)))
    }),
    handleReorder: withReferentialErrors(domain, async (req, res) => {
      res.json((await service.reorder(getOrderIds(req))).map(toResponse))
    }),
    handleMerge: withReferentialErrors(domain, async (req, res) => {
      const id = getId(req)
      res.json(toResponse(await service.merge(id, getMergeTarget(req, id))))
    }),
    handleRemove: withReferentialErrors(domain, async (req, res) => {
      await service.remove(getId(req))
      res.status(204).end()
    }),
  }
}
