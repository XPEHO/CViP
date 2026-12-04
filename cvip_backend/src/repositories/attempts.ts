/** Atomic counting of the password attempts on a subject (account or link recipient) from one client address, and their temporary lock. */
import { createHash } from 'node:crypto'
import type { ObjectLiteral, QueryDeepPartialEntity, Repository } from 'typeorm'

/** Lock rule of an attempt made at `now`: the attempt that reaches `max` locks the address until `lockedUntil`. */
export interface AttemptPolicy {
  now: Date
  max: number
  /** Failures made before this date no longer count. */
  windowStart: Date
  lockedUntil: Date
  /** Rows without any attempt since this date are deleted (the counters are kept no longer than needed). */
  forgetBefore: Date
}

/** Property and column, in the attempt entity, of the subject the password belongs to. */
export interface AttemptSubject {
  property: string
  column: string
}

/** Stored form of a client address: its SHA-256 fingerprint, never the address itself. */
const clientKeyOf = (address: string): string => createHash('sha256').update(address).digest('hex')

/**
 * Counts one more attempt from this address, before the password is checked, unless the address is
 * locked for this subject; returns `false` if it is. Other addresses keep their own counter: nobody can
 * lock an account or a link for everyone by entering wrong passwords.
 * A single `UPDATE` reads and writes the counter: concurrent attempts can never exceed the limit.
 * The counter restarts when it locks, so the next lock again takes `max` attempts.
 */
export const reserveAttempt = async <E extends ObjectLiteral>(
  repository: Repository<E>,
  subject: AttemptSubject,
  subjectId: string,
  clientAddress: string,
  policy: AttemptPolicy,
): Promise<boolean> => {
  const clientKey = clientKeyOf(clientAddress)
  await repository
    .createQueryBuilder()
    .delete()
    .where('last_attempt_at < :forgetBefore', { forgetBefore: policy.forgetBefore })
    .execute()
  await repository
    .createQueryBuilder()
    .insert()
    .values({
      [subject.property]: subjectId,
      clientKey,
      failedAttempts: 0,
      lockedUntil: null,
      lastAttemptAt: policy.now,
    } as unknown as QueryDeepPartialEntity<E>)
    .orIgnore()
    .execute()
  // Every expression of the SET reads the row as it was before the update.
  const next = 'CASE WHEN last_attempt_at <= :windowStart THEN 1 ELSE failed_attempts + 1 END'
  const result = await repository
    .createQueryBuilder()
    .update()
    .set({
      failedAttempts: () => `CASE WHEN ${next} >= :max THEN 0 ELSE ${next} END`,
      lockedUntil: () => `CASE WHEN ${next} >= :max THEN CAST(:lockedUntil AS timestamptz) END`,
      lastAttemptAt: () => 'CAST(:now AS timestamptz)',
    } as unknown as QueryDeepPartialEntity<E>)
    .where(`${subject.column} = :subjectId`, { subjectId })
    .andWhere('client_key = :clientKey', { clientKey })
    .andWhere('(locked_until IS NULL OR locked_until <= :now)')
    .setParameters({
      max: policy.max,
      windowStart: policy.windowStart,
      lockedUntil: policy.lockedUntil,
      now: policy.now,
    })
    .execute()
  return result.affected === 1
}

/** Forgets the attempts of this address after a right password. */
export const clearAttempts = async <E extends ObjectLiteral>(
  repository: Repository<E>,
  subject: AttemptSubject,
  subjectId: string,
  clientAddress: string,
): Promise<void> => {
  await repository
    .createQueryBuilder()
    .delete()
    .where(`${subject.column} = :subjectId`, { subjectId })
    .andWhere('client_key = :clientKey', { clientKey: clientKeyOf(clientAddress) })
    .execute()
}

/** Forgets the attempts of every address, which lifts every lock of the subject. */
export const clearAllAttempts = async <E extends ObjectLiteral>(
  repository: Repository<E>,
  subject: AttemptSubject,
  subjectId: string,
): Promise<void> => {
  await repository
    .createQueryBuilder()
    .delete()
    .where(`${subject.column} = :subjectId`, { subjectId })
    .execute()
}
