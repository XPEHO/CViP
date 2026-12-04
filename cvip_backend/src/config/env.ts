/** Application configuration read from environment variables. */
import { randomBytes } from 'node:crypto'

/** Value of a required environment variable; throws if it is missing. */
const required = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`)
  return value
}

/** Shortest accepted `JWT_SECRET`: a short secret can be found by brute force, then any token forged. */
export const MIN_JWT_SECRET_LENGTH = 32

/** Signing secret of the tokens; throws when it is missing in production or too short. */
export const readJwtSecret = (env: NodeJS.ProcessEnv): string => {
  const secret = env.JWT_SECRET
  if (!secret) {
    if (env.NODE_ENV === 'production') {
      throw new Error("Variable d'environnement manquante : JWT_SECRET")
    }
    // Outside production a missing secret gets a random one: sessions then end when the process restarts.
    return randomBytes(32).toString('hex')
  }
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET trop court : au moins ${MIN_JWT_SECRET_LENGTH} caractères (par exemple openssl rand -hex 32)`,
    )
  }
  return secret
}

/** Configuration validated when the module loads: the application does not start if it is incomplete. */
export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: readJwtSecret(process.env),
  /** Lifetime of an internal session. */
  sessionDuration: process.env.SESSION_DURATION ?? '8h',
  /** How long a client device keeps access to a shared CV after entering its password. */
  shareDeviceDuration: process.env.SHARE_DEVICE_DURATION ?? '7d',
}
