/** Passwords, random tokens and signed tokens: hashing, generation and the password policy. */
import { createHash, randomBytes, randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jsonwebtoken from 'jsonwebtoken'
import type { StringValue } from 'ms'
import { config } from '../config/env.ts'

/** bcrypt cost of the password hashes (same as Hortibat). */
const BCRYPT_COST = 12

/** Minimum length of a password chosen by a user. */
const MIN_PASSWORD_LENGTH = 12

/** Hash of a password. */
export const hashPassword = (password: string): Promise<string> =>
  bcrypt.hash(password, BCRYPT_COST)

/** Whether a password matches its hash. */
export const verifyPassword = (password: string, hash: string): Promise<boolean> =>
  bcrypt.compare(password, hash)

// Hash compared when the account does not exist, so that the response time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync('cvip-dummy-password', BCRYPT_COST)

/** Spends the time of a real comparison, for unknown accounts. */
export const spendPasswordCheck = async (password: string): Promise<void> => {
  await bcrypt.compare(password, DUMMY_HASH)
}

// No ambiguous characters (0/O, 1/l/I): the password is read and typed by a person.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'

/** Random password readable by a person, for temporary passwords and shared links. */
export const generatePassword = (length = 14): string =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

/** Reasons a password is refused, empty when it follows the policy (length and three kinds of characters). */
export const passwordWeaknesses = (password: string): string[] => {
  const reasons: string[] = []
  if (password.length < MIN_PASSWORD_LENGTH) {
    reasons.push(`au moins ${MIN_PASSWORD_LENGTH} caractères`)
  }
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((re) => re.test(password)).length
  if (kinds < 3) {
    reasons.push(
      'au moins trois types de caractères parmi minuscules, majuscules, chiffres et symboles',
    )
  }
  return reasons
}

/** Random URL token of 256 bits. */
export const generateUrlToken = (): string => randomBytes(32).toString('base64url')

/** SHA-256 fingerprint of a token, the only form stored in the database. */
export const fingerprint = (token: string): string =>
  createHash('sha256').update(token).digest('hex')

/** Only algorithm of the signed tokens; `verify` refuses any other, `none` included. */
const JWT_ALGORITHM = 'HS256'

/** Signs a payload with the application secret. */
export const signPayload = (payload: object, expiresIn: string): string =>
  jsonwebtoken.sign(payload, config.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: expiresIn as StringValue,
  })

/** Expiry date of a token signed by `signPayload`. */
export const expiryOf = (token: string): Date => {
  const decoded = jsonwebtoken.decode(token)
  const exp = typeof decoded === 'object' && decoded !== null ? decoded.exp : undefined
  if (typeof exp !== 'number') throw new Error('Jeton signé sans date d’expiration')
  return new Date(exp * 1000)
}

/** Payload of a signed token, or `null` if it is invalid or expired. */
export const readPayload = (token: string): Record<string, unknown> | null => {
  try {
    const decoded = jsonwebtoken.verify(token, config.jwtSecret, { algorithms: [JWT_ALGORITHM] })
    return typeof decoded === 'object' ? (decoded as Record<string, unknown>) : null
  } catch {
    return null
  }
}
