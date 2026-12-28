/** Calls about the settings of the application. */
import { request } from '../core/http-client'

/** Settings of the application, in days. */
export interface Settings {
  /** Days after which a CV neither changed nor confirmed is to update. */
  stale_after_days: number
  /** Days the data of a disabled consultant are meant to be kept. */
  retention_days: number
}

/** Reads the settings. */
export const getSettings = (): Promise<Settings> => request('/settings')

/** Changes the settings given, the others stay. */
export const updateSettings = (change: Partial<Settings>): Promise<Settings> =>
  request('/settings', { method: 'PATCH', body: JSON.stringify(change) })
