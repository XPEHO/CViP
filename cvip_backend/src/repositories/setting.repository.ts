/** Access to the settings of the application, kept in a single row. */
import type { DataSource } from 'typeorm'
import { AppSetting } from '../entities/AppSetting.ts'

/** Values of the settings. */
export type Settings = Omit<AppSetting, 'id'>

/** Persistence operations of the settings. */
export interface SettingRepository {
  read: () => Promise<Settings>
  /** Writes only the settings given, so that two changes of different ones both hold. */
  update: (change: Partial<Settings>) => Promise<Settings>
}

/** Creates the settings repository. */
export const createSettingRepository = (dataSource: DataSource): SettingRepository => {
  const settings = dataSource.getRepository(AppSetting)

  /** Settings of the single row, without its key. */
  const read = async (): Promise<Settings> => {
    const { staleAfterDays, retentionDays } = await settings.findOneByOrFail({ id: true })
    return { staleAfterDays, retentionDays }
  }

  return {
    read,
    update: async (change) => {
      await settings.update({ id: true }, change)
      return read()
    },
  }
}
