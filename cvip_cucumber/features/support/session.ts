/** Sign-in of the E2E administrator and creation of accounts for the other roles. */
import { randomBytes } from 'node:crypto'
import { callApi } from './http.ts'

/** Roles of the API, by the French name used in the scenarios. */
export const ROLE_NAMES: Record<string, string> = {
  consultant: 'consultant',
  commercial: 'commercial',
  manager: 'manager',
  RH: 'hr',
  administrateur: 'admin',
}

/** Token of the administrator, shared by the scenarios of the run. */
let adminToken: Promise<string> | undefined

/** Strong random password that satisfies the password policy. */
const newPassword = (): string => `Cvip-E2E-${randomBytes(8).toString('hex')}-2026`

/** Signs in with a temporary password, changes it and returns the session token. */
async function activate(email: string, temporary: string, client?: string): Promise<string> {
  const login = await callApi('POST', '/auth/login', {
    body: { email, password: temporary },
    ...(client ? { client } : {}),
  })
  const first = login.body as { user?: { must_change_password?: boolean } }
  if (login.status !== 200 || !login.session)
    throw new Error(`Connexion impossible pour ${email} : ${JSON.stringify(login.body)}`)
  if (!first.user?.must_change_password) return login.session
  const changed = await callApi('PATCH', '/auth/me/password', {
    token: login.session,
    body: { current_password: temporary, new_password: newPassword() },
    ...(client ? { client } : {}),
  })
  const token = changed.session
  if (changed.status !== 200 || !token)
    throw new Error(`Changement du mot de passe impossible : ${JSON.stringify(changed.body)}`)
  return token
}

/**
 * Session of the administrator of the stack, from `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`: the final
 * password given to `seed:admin` through `SEED_ADMIN_PASSWORD` (a temporary password is also accepted and
 * replaced on first use).
 */
export function signInAdministrator(): Promise<string> {
  adminToken ??= (async () => {
    const { E2E_ADMIN_EMAIL: email, E2E_ADMIN_PASSWORD: password } = process.env
    if (!email || !password)
      throw new Error(
        'E2E_ADMIN_EMAIL et E2E_ADMIN_PASSWORD sont requis (voir cvip_cucumber/CLAUDE.md).',
      )
    return activate(email, password)
  })()
  return adminToken
}

/** Creates an account of the given role, activates it and returns its session token. */
export async function signInAs(roleName: string, tag: string, client?: string): Promise<string> {
  const role = ROLE_NAMES[roleName]
  if (!role) throw new Error(`Rôle inconnu : ${roleName}`)
  const email = `${tag}-${role}@example.org`.toLowerCase()
  const created = await callApi('POST', '/users', {
    token: await signInAdministrator(),
    ...(client ? { client } : {}),
    body: {
      email,
      roles: [role],
      ...(role === 'consultant' ? { first_name: 'Test', last_name: tag } : {}),
    },
  })
  const temporary = (created.body as { temporary_password?: string }).temporary_password
  if (created.status !== 201 || !temporary)
    throw new Error(`Création du compte impossible : ${JSON.stringify(created.body)}`)
  return activate(email, temporary, client)
}
