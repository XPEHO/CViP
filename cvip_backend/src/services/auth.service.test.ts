import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { User } from '../entities/User.ts'
import type { UserRole } from '../entities/roles.ts'
import type { UserRepository } from '../repositories/user.repository.ts'
import {
  AdministratorExistsError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidRolesError,
  InvalidSessionError,
  TemporaryPasswordExpiredError,
  WeakPasswordError,
} from './auth.errors.ts'
import {
  createAuthService,
  mayManageAccount,
  TEMPORARY_PASSWORD_VALIDITY_MS,
} from './auth.service.ts'
import type { AuthCrypto, AuthUser } from './auth.service.ts'

const NOW = new Date('2026-06-01T10:00:00Z')

/** Account as stored; the password hash of `secret` is `hash:secret`. */
const account = (overrides: Partial<User & { passwordHash: string }> = {}) =>
  ({
    id: 'u1',
    email: 'camille@example.com',
    name: null,
    consultantName: null,
    passwordHash: 'hash:Bon-mot-de-passe-1',
    roles: ['commercial'],
    consultantId: null,
    mustChangePassword: false,
    temporaryPasswordExpiresAt: null,
    lockedUntil: null,
    sessionVersion: 3,
    active: true,
    ...overrides,
  }) as User & { passwordHash: string }

/** Signed-in user holding these roles. */
const actor = (roles: UserRole[], id = 'actor'): AuthUser => ({
  id,
  email: `${id}@example.com`,
  name: null,
  roles,
  consultantId: null,
  mustChangePassword: false,
})

/** Calls recorded by the fakes. */
interface Calls {
  spent: number
  successes: number
  created: unknown[]
  passwordChanges: unknown[]
  updates: unknown[]
}

/** Fake crypto: readable hashes and sessions, a password is weak when shorter than 12 characters. */
const fakeCrypto = (calls: Calls): AuthCrypto => ({
  hashPassword: async (password) => `hash:${password}`,
  verifyPassword: async (password, hash) => hash === `hash:${password}`,
  spendPasswordCheck: async () => {
    calls.spent++
  },
  generatePassword: () => 'Provisoire-123',
  passwordWeaknesses: (password) => (password.length < 12 ? ['trop court'] : []),
  signSession: ({ sub, sv }) => `${sub}.${sv}`,
  readSession: (token) => {
    const [sub, sv] = token.split('.')
    return sub && sv ? { sub, sv: Number(sv) } : null
  },
})

/** Service over a fake repository holding `user`; `locked` refuses every login attempt. */
const setup = (
  user: (User & { passwordHash: string }) | null = account(),
  options: { locked?: boolean; hasAdministrator?: boolean } = {},
) => {
  const calls: Calls = { spent: 0, successes: 0, created: [], passwordChanges: [], updates: [] }
  const repository = {
    findByEmailWithHash: async () => user,
    findByIdWithHash: async () => user,
    findById: async () => user,
    list: async () => (user ? [user] : []),
    hasAdministrator: async () => options.hasAdministrator ?? false,
    create: async (values: unknown) => {
      calls.created.push(values)
      return account()
    },
    reserveLoginAttempt: async () => !options.locked,
    recordLoginSuccess: async () => {
      calls.successes++
    },
    changePassword: async (_id: string, change: unknown) => {
      calls.passwordChanges.push(change)
      return account({ sessionVersion: 4, mustChangePassword: false })
    },
    endSessions: async () => undefined,
    listActiveWithRoles: async () => [],
    updateAccount: async (_id: string, change: unknown) => {
      calls.updates.push(change)
      return user
    },
  } satisfies UserRepository
  return { service: createAuthService(repository, fakeCrypto(calls), () => NOW), calls }
}

describe('connexion', () => {
  test('un bon mot de passe ouvre une session signée de la version de session du compte', async () => {
    const { service, calls } = setup()
    const session = await service.login('camille@example.com', 'Bon-mot-de-passe-1', '192.0.2.1')
    assert.equal(session.token, 'u1.3')
    assert.deepEqual(session.user.roles, ['commercial'])
    assert.equal(calls.successes, 1)
  })

  test('un compte inconnu, désactivé ou verrouillé répond comme un mauvais mot de passe, après un calcul de hachage', async () => {
    for (const { user, locked } of [
      { user: null, locked: false },
      { user: account({ active: false }), locked: false },
      { user: account(), locked: true },
    ]) {
      const { service, calls } = setup(user, { locked })
      await assert.rejects(
        service.login('camille@example.com', 'Bon-mot-de-passe-1', '192.0.2.1'),
        InvalidCredentialsError,
      )
      assert.equal(calls.spent, 1)
      assert.equal(calls.successes, 0)
    }
  })

  test('un mauvais mot de passe ne compte pas de succès', async () => {
    const { service, calls } = setup()
    await assert.rejects(
      service.login('camille@example.com', 'faux', '192.0.2.1'),
      InvalidCredentialsError,
    )
    assert.equal(calls.successes, 0)
  })

  test('un mot de passe provisoire échu est refusé', async () => {
    const expired = account({
      mustChangePassword: true,
      temporaryPasswordExpiresAt: new Date(NOW.getTime() - 1),
    })
    const { service } = setup(expired)
    await assert.rejects(
      service.login('camille@example.com', 'Bon-mot-de-passe-1', '192.0.2.1'),
      TemporaryPasswordExpiredError,
    )
  })
})

describe('session', () => {
  test('un jeton dont la version de session a changé est refusé', async () => {
    const { service } = setup()
    assert.equal((await service.authenticate('u1.3')).id, 'u1')
    await assert.rejects(service.authenticate('u1.2'), InvalidSessionError)
    await assert.rejects(service.authenticate('illisible'), InvalidSessionError)
  })

  test('la session porte le nom du compte, sinon celui de la fiche consultant', async () => {
    const nameOf = async (values: Partial<User>) =>
      (await setup(account(values)).service.authenticate('u1.3')).name
    assert.equal(
      await nameOf({ name: 'Dominique Exemple', consultantName: 'D. E.' }),
      'Dominique Exemple',
    )
    assert.equal(await nameOf({ consultantName: 'Camille Exemple' }), 'Camille Exemple')
    assert.equal(await nameOf({}), null)
  })

  test('un compte désactivé perd sa session', async () => {
    const { service } = setup(account({ active: false }))
    await assert.rejects(service.authenticate('u1.3'), InvalidSessionError)
  })
})

describe('changement de mot de passe', () => {
  test('le nouveau mot de passe doit différer de l’actuel et respecter la politique', async () => {
    const { service } = setup()
    await assert.rejects(
      service.changeOwnPassword('u1', 'Bon-mot-de-passe-1', 'Bon-mot-de-passe-1'),
      WeakPasswordError,
    )
    await assert.rejects(
      service.changeOwnPassword('u1', 'Bon-mot-de-passe-1', 'court'),
      WeakPasswordError,
    )
  })

  test('un mot de passe choisi n’est plus provisoire et ouvre une nouvelle session', async () => {
    const { service, calls } = setup()
    const changed = await service.changeOwnPassword(
      'u1',
      'Bon-mot-de-passe-1',
      'Nouveau-mot-de-passe-2',
    )
    assert.deepEqual(calls.passwordChanges, [
      {
        passwordHash: 'hash:Nouveau-mot-de-passe-2',
        temporary: false,
        temporaryPasswordExpiresAt: null,
      },
    ])
    assert.equal(changed.mustChangePassword, false)
  })

  test('une nouvelle session s’ouvre pour un compte actif, jamais pour un compte désactivé', async () => {
    const active = await setup().service.openSession('u1')
    assert.equal(active.user.id, 'u1')
    assert.match(active.token, /^u1\.\d+$/)
    await assert.rejects(
      setup(account({ active: false })).service.openSession('u1'),
      InvalidSessionError,
    )
  })
})

describe('gestion des comptes', () => {
  test('les RH gèrent les comptes consultant seulement, l’administrateur tous les comptes', () => {
    assert.equal(mayManageAccount(actor(['hr']), ['consultant']), true)
    assert.equal(mayManageAccount(actor(['hr']), ['consultant', 'commercial']), false)
    assert.equal(mayManageAccount(actor(['admin']), ['hr', 'commercial']), true)
    assert.equal(mayManageAccount(actor(['commercial']), ['consultant']), false)
  })

  test('un compte créé reçoit un mot de passe provisoire valable 72 h', async () => {
    const { service, calls } = setup()
    const created = await service.createAccount(actor(['hr']), {
      email: 'nouveau@example.com',
      roles: ['consultant'],
      consultant: { firstName: 'Alex', lastName: 'Exemple' },
    })
    assert.equal(created.temporaryPassword, 'Provisoire-123')
    assert.deepEqual(calls.created, [
      {
        email: 'nouveau@example.com',
        roles: ['consultant'],
        consultant: { firstName: 'Alex', lastName: 'Exemple' },
        passwordHash: 'hash:Provisoire-123',
        temporaryPasswordExpiresAt: new Date(NOW.getTime() + TEMPORARY_PASSWORD_VALIDITY_MS),
      },
    ])
    await assert.rejects(
      service.createAccount(actor(['hr']), { email: 'x@example.com', roles: ['commercial'] }),
      ForbiddenError,
    )
  })

  test('personne ne se désactive ni ne change ses propres rôles', async () => {
    const { service, calls } = setup(account({ id: 'admin', roles: ['admin'] }))
    const self = actor(['admin'], 'admin')
    await assert.rejects(service.updateAccount(self, 'admin', { active: false }), ForbiddenError)
    await assert.rejects(service.updateAccount(self, 'admin', { roles: ['hr'] }), ForbiddenError)
    assert.deepEqual(calls.updates, [])
  })

  test('seul l’administrateur change les rôles', async () => {
    const { service } = setup(account({ roles: ['consultant'], consultantId: 'c1' }))
    await assert.rejects(
      service.updateAccount(actor(['hr']), 'u1', { roles: ['consultant', 'commercial'] }),
      ForbiddenError,
    )
  })

  test('le rôle consultant reste sur un compte lié à un CV et exige un nom quand on l’ajoute', async () => {
    const linked = setup(account({ roles: ['consultant'], consultantId: 'c1' }))
    await assert.rejects(
      linked.service.updateAccount(actor(['admin']), 'u1', { roles: ['commercial'] }),
      InvalidRolesError,
    )
    const unlinked = setup(account())
    await assert.rejects(
      unlinked.service.updateAccount(actor(['admin']), 'u1', {
        roles: ['commercial', 'consultant'],
      }),
      InvalidRolesError,
    )
  })
})

describe('premier administrateur', () => {
  test('refusé dès qu’un administrateur actif existe', async () => {
    const { service } = setup(null, { hasAdministrator: true })
    await assert.rejects(
      service.bootstrapAdministrator('admin@example.com', 'Definitif-mot-de-passe-9'),
      AdministratorExistsError,
    )
  })

  test('créé avec le mot de passe choisi, s’il est robuste', async () => {
    const { service, calls } = setup(null)
    await assert.rejects(
      service.bootstrapAdministrator('admin@example.com', 'court'),
      WeakPasswordError,
    )
    await service.bootstrapAdministrator('admin@example.com', 'Definitif-mot-de-passe-9')
    assert.deepEqual(calls.created.at(-1), {
      email: 'admin@example.com',
      roles: ['admin'],
      passwordHash: 'hash:Definitif-mot-de-passe-9',
      temporaryPasswordExpiresAt: null,
    })
  })
})
