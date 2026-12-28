/** Controller of the skills: common operations and resolution of a free-text entry. */
import type { RequestHandler } from 'express'
import { SKILL_KINDS } from '../entities/Skill.ts'
import type { Skill } from '../entities/Skill.ts'
import { getBody, toResponse } from '../mappers/http.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { SkillService } from '../services/skill.service.ts'
import { parseList, parseOptionalUuid, parseUuid } from '../utils/validation.ts'
import type { FieldSpecs } from '../utils/validation.ts'
import {
  createMergeableReferentialController,
  withReferentialErrors,
} from './referential.controller.ts'
import type { MergeableReferentialController } from './referential.controller.ts'

/** Fields of the JSON body of a skill. */
export const SKILL_FIELDS = {
  name: { type: 'name', required: true },
  kind: { type: 'enum', values: SKILL_KINDS },
  category_id: { type: 'custom', parse: parseOptionalUuid },
  active: { type: 'boolean' },
  needs_review: { type: 'boolean' },
} satisfies FieldSpecs

/** HTTP handlers of the skills. */
export interface SkillController extends MergeableReferentialController {
  handleResolveSkill: RequestHandler
  handleSetCategory: RequestHandler
  handleListToReview: RequestHandler
}

/** Creates the HTTP handlers of the skills. */
export const createSkillController = (service: SkillService): SkillController => ({
  ...createMergeableReferentialController<Skill>(service, {
    domain: 'SKILL',
    fields: SKILL_FIELDS,
  }),

  /** Free-text entry from a CV: returns the existing skill (200) or creates it (201). */
  handleResolveSkill: withReferentialErrors('SKILL', async (req, res) => {
    const { name, categoryId } = getBody(req, {
      name: SKILL_FIELDS.name,
      category_id: SKILL_FIELDS.category_id,
    }) as { name: string; categoryId?: string | null }
    const { skill, created } = await service.resolve(name, currentUser(req), categoryId)
    res.status(created ? 201 : 200).json(toResponse(skill))
  }),

  handleListToReview: async (_req, res) => {
    res.json((await service.listToReview()).map(toResponse))
  },

  /** Gives one category, or none, to several skills at once. */
  handleSetCategory: withReferentialErrors('SKILL', async (req, res) => {
    const { ids, categoryId } = getBody(req, {
      ids: {
        type: 'custom',
        required: true,
        parse: (value, key) => parseList(value, key, 500).map((id) => parseUuid(id, key)),
      },
      category_id: { ...SKILL_FIELDS.category_id, required: true },
    }) as { ids: string[]; categoryId: string | null }
    await service.setCategory(ids, categoryId)
    res.status(204).end()
  }),
})
