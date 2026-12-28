/** HTTP handlers of the settings. */
import type { RequestHandler } from 'express'
import { getBody, toResponse } from '../mappers/http.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { Settings } from '../repositories/setting.repository.ts'
import type { SettingService } from '../services/setting.service.ts'
import { parseInteger } from '../utils/validation.ts'
import type { FieldSpec, FieldSpecs } from '../utils/validation.ts'

/** Longest delay accepted, in days (a century). */
export const MAX_DAYS = 36_500

/** Body field holding a number of days. */
const DAYS: FieldSpec = {
  type: 'custom',
  parse: (value, key) => parseInteger(value, key, 1, MAX_DAYS),
}

/** Fields of the JSON body of the settings. */
const SETTING_FIELDS: FieldSpecs = { stale_after_days: DAYS, retention_days: DAYS }

/** HTTP handlers of the settings. */
export const createSettingController = (service: SettingService) => ({
  handleReadSettings: (async (_req, res) => {
    res.json(toResponse(await service.read()))
  }) satisfies RequestHandler,

  handleUpdateSettings: (async (req, res) => {
    const change = getBody(req, SETTING_FIELDS, { partial: true }) as Partial<Settings>
    res.json(toResponse(await service.update(currentUser(req), change)))
  }) satisfies RequestHandler,
})
