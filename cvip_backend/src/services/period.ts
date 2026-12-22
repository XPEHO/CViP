/** Rule shared by the periods of the projects and of the missions. */
import { InvalidPeriodError } from './project.errors.ts'

/** Refuses an end that comes before the start; dates are `YYYY-MM-DD`, `null` when not known. */
export const assertPeriod = (startOn: string, ...ends: (string | null)[]): void => {
  if (ends.some((end) => end !== null && end < startOn)) throw new InvalidPeriodError()
}
