/** Settings routes (`/settings`): read by any signed-in user, changed by an administrator. */
import { Router } from 'express'
import { createSettingController } from '../controllers/setting.controller.ts'
import type { SettingService } from '../services/setting.service.ts'

/** Settings router; the service checks the `manageSettings` capability. */
export const createSettingRouter = (service: SettingService): Router => {
  const controller = createSettingController(service)
  return Router()
    .get('/', controller.handleReadSettings)
    .patch('/', controller.handleUpdateSettings)
}
