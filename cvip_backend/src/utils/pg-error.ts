/** Reading the SQLSTATE code of a PostgreSQL error, raw (`pg`) or wrapped by TypeORM. */

/** Text field of a PostgreSQL error, read on the error itself or on the driver error TypeORM wraps. */
const pgField = (err: unknown, key: 'code' | 'constraint'): string | undefined => {
  if (typeof err !== 'object' || err === null) return undefined
  const { driverError, ...own } = err as Record<string, unknown> & {
    driverError?: Record<string, unknown>
  }
  const value = typeof own[key] === 'string' ? own[key] : driverError?.[key]
  return typeof value === 'string' ? value : undefined
}

/** Returns the SQLSTATE code of an error, or `undefined` if it is not one. */
export const pgErrorCode = (err: unknown): string | undefined => pgField(err, 'code')

/** Tells whether the error is a uniqueness constraint violation (SQLSTATE 23505). */
export const isUniqueViolation = (err: unknown): boolean => pgErrorCode(err) === '23505'

/** Tells whether the error is a foreign key violation (SQLSTATE 23503). */
export const isForeignKeyViolation = (err: unknown): boolean => pgErrorCode(err) === '23503'

/** Name of the constraint a PostgreSQL error violated, or `undefined` if it names none. */
export const pgConstraint = (err: unknown): string | undefined => pgField(err, 'constraint')
