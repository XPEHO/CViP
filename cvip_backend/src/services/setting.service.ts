/** Settings service: every signed-in user reads them, an administrator changes them. */
import type { SettingRepository, Settings } from '../repositories/setting.repository.ts'
import { assertCan } from './auth.service.ts'
import type { AuthUser } from './auth.service.ts'

/** Operations on the settings. */
export interface SettingService {
  read: () => Promise<Settings>
  update: (actor: AuthUser, change: Partial<Settings>) => Promise<Settings>
}

/** Creates the settings service. */
export const createSettingService = (repository: SettingRepository): SettingService => ({
  read: () => repository.read(),
  update: async (actor, change) => {
    assertCan(actor, 'manageSettings')
    return repository.update(change)
  },
})
