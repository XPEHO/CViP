import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import type { UserRole } from '../entities/roles.ts'
import type {
  ClientContact,
  ClientDetail,
  ClientInput,
  ClientRepository,
  ReferenceLookup,
} from '../repositories/client.repository.ts'
import { ForbiddenError } from './auth.errors.ts'
import type { AuthUser } from './auth.service.ts'
import {
  ClientArchivedError,
  ClientContactNotFoundError,
  ClientInvalidReferenceError,
  ClientNotFoundError,
} from './client.errors.ts'
import { createClientService } from './client.service.ts'

/** Signed-in user holding these roles. */
const userWith = (roles: UserRole[], id = `user-${roles.join('-')}`): AuthUser => ({
  id,
  email: 'user@example.com',
  name: null,
  roles,
  consultantId: null,
  mustChangePassword: false,
})

const commercial = userWith(['commercial'], 'sales-1')

/** Client as the repository returns it. */
const stored = (archivedAt: Date | null = null): ClientDetail => ({
  id: 'client-1',
  name: 'Client Exemple',
  siret: null,
  sectorId: null,
  sectorName: null,
  address: null,
  postalCode: null,
  city: null,
  country: null,
  emailDomain: null,
  citationRule: 'citable',
  anonymizedLabel: null,
  ownerId: 'sales-1',
  ownerName: 'Sophie Exemple',
  archivedAt,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  contacts: [],
})

const contact: ClientContact = {
  id: 'contact-1',
  name: 'Alex Exemple',
  jobTitle: null,
  email: null,
  phone: null,
}

/** Service over a recording fake repository. */
const setup = (
  options: { client?: ClientDetail | null; owners?: string[]; sectors?: string[] } = {},
) => {
  const calls = {
    listed: [] as unknown[],
    created: [] as unknown[],
    updated: [] as unknown[],
    archived: [] as unknown[],
    contacts: [] as unknown[],
    ownerRoles: [] as unknown[],
  }
  const client = options.client === undefined ? stored() : options.client
  const lookup: ReferenceLookup = {
    isOwnerUsable: async (id) => (options.owners ?? ['sales-1', 'sales-2']).includes(id),
    isSectorUsable: async (id) => (options.sectors ?? ['sector-1']).includes(id),
  }
  const repository: ClientRepository = {
    list: async (filter) => {
      calls.listed.push(filter)
      return { items: [], total: 0 }
    },
    listNames: async () => [],
    findById: async () => client,
    create: async (values, check) => {
      await check(lookup)
      calls.created.push(values)
      return 'client-1'
    },
    update: async (_id, values, guard) => {
      if (!client) return false
      await guard(client, lookup)
      calls.updated.push(values)
      return true
    },
    setArchived: async (_id, archived) => {
      calls.archived.push(archived)
      return client !== null
    },
    addContact: async (_id, values, guard) => {
      if (!client) return null
      await guard(client, lookup)
      calls.contacts.push(['add', values])
      return { ...contact, ...values }
    },
    updateContact: async (_id, contactId, values, guard) => {
      if (!client || contactId !== 'contact-1') return null
      await guard(client, lookup)
      calls.contacts.push(['update', values])
      return { ...contact, ...values }
    },
    removeContact: async (_id, contactId, guard) => {
      if (!client || contactId !== 'contact-1') return false
      await guard(client, lookup)
      calls.contacts.push(['remove', contactId])
      return true
    },
  }
  const accounts = {
    listActiveWithRoles: async (roles: readonly UserRole[]) => {
      calls.ownerRoles.push(roles)
      return [{ id: 'sales-1', name: 'Sophie Exemple' }]
    },
  }
  return { service: createClientService(repository, accounts), calls }
}

const input: ClientInput = {
  name: 'Client Exemple',
  siret: null,
  sectorId: null,
  address: null,
  postalCode: null,
  city: null,
  country: null,
  emailDomain: null,
  citationRule: 'citable',
  anonymizedLabel: null,
}

/** Page asked of the list when a test does not care. */
const FIRST_PAGE = { offset: 0, limit: 50 }

describe('droits sur les clients', () => {
  test('les commerciaux et les administrateurs gèrent les clients, les autres rôles sont refusés', async () => {
    for (const roles of [['commercial'], ['admin']] as const) {
      const { service } = setup()
      const user = userWith([...roles])
      await service.list(user, FIRST_PAGE)
      await service.get(user, 'client-1')
      await service.create(user, input)
      await service.update(user, 'client-1', { city: 'Lille' })
      await service.archive(user, 'client-1')
      await service.restore(user, 'client-1')
      await service.listOwners(user)
      await service.addContact(user, 'client-1', { name: 'Alex' } as never)
    }
    for (const roles of [['consultant'], ['manager'], ['hr']] as const) {
      const { service, calls } = setup()
      const user = userWith([...roles])
      for (const attempt of [
        service.list(user, FIRST_PAGE),
        service.get(user, 'client-1'),
        service.create(user, input),
        service.update(user, 'client-1', { city: 'Lille' }),
        service.archive(user, 'client-1'),
        service.restore(user, 'client-1'),
        service.listOwners(user),
        service.addContact(user, 'client-1', { name: 'Alex' } as never),
        service.updateContact(user, 'client-1', 'contact-1', { phone: null }),
        service.removeContact(user, 'client-1', 'contact-1'),
      ]) {
        await assert.rejects(attempt, ForbiddenError, roles.join())
      }
      assert.deepEqual(
        [calls.created, calls.updated, calls.archived, calls.contacts],
        [[], [], [], []],
      )
    }
  })
})

describe('liste des clients', () => {
  test('« mes clients » filtre sur le compte connecté', async () => {
    const { service, calls } = setup()
    await service.list(commercial, { ...FIRST_PAGE, q: 'banque', mine: true })
    await service.list(commercial, { offset: 100, limit: 25, includeArchived: true })
    assert.deepEqual(calls.listed, [
      { ...FIRST_PAGE, q: 'banque', ownerId: 'sales-1' },
      { offset: 100, limit: 25, includeArchived: true },
    ])
  })

  test('les responsables possibles sont les comptes qui gèrent les clients', async () => {
    const { service, calls } = setup()
    assert.deepEqual(await service.listOwners(commercial), [
      { id: 'sales-1', name: 'Sophie Exemple' },
    ])
    assert.deepEqual(calls.ownerRoles, [['commercial', 'admin']])
  })
})

describe('création et modification', () => {
  test('le créateur devient responsable d’affaires par défaut', async () => {
    const { service, calls } = setup()
    await service.create(commercial, input)
    assert.deepEqual(calls.created, [{ ...input, ownerId: 'sales-1' }])
  })

  test('un autre responsable est accepté s’il peut gérer les clients, refusé sinon', async () => {
    const { service, calls } = setup()
    await service.create(commercial, { ...input, ownerId: 'sales-2' })
    assert.equal((calls.created[0] as { ownerId: string }).ownerId, 'sales-2')
    await assert.rejects(
      service.create(commercial, { ...input, ownerId: 'consultant-9' }),
      ClientInvalidReferenceError,
    )
    await assert.rejects(
      service.update(commercial, 'client-1', { ownerId: 'consultant-9' }),
      ClientInvalidReferenceError,
    )
    assert.equal(calls.created.length, 1)
    assert.deepEqual(calls.updated, [])
  })

  test('le secteur doit exister dans le référentiel, actif et non fusionné', async () => {
    const { service, calls } = setup()
    await service.create(commercial, { ...input, sectorId: 'sector-1' })
    await service.update(commercial, 'client-1', { sectorId: 'sector-1' })
    await service.update(commercial, 'client-1', { sectorId: null })
    await assert.rejects(
      service.create(commercial, { ...input, sectorId: 'sector-9' }),
      ClientInvalidReferenceError,
    )
    await assert.rejects(
      service.update(commercial, 'client-1', { sectorId: 'sector-9' }),
      ClientInvalidReferenceError,
    )
    assert.equal(calls.created.length, 1)
    assert.equal(calls.updated.length, 2)
  })

  test('un secteur ou un responsable devenus inutilisables ne bloquent pas la modification quand on les garde', async () => {
    const { service, calls } = setup({
      client: { ...stored(), sectorId: 'sector-old', ownerId: 'left-1' },
      owners: [],
      sectors: [],
    })
    await service.update(commercial, 'client-1', {
      city: 'Lille',
      sectorId: 'sector-old',
      ownerId: 'left-1',
    })
    assert.equal(calls.updated.length, 1)
    await assert.rejects(
      service.update(commercial, 'client-1', { sectorId: 'sector-9' }),
      ClientInvalidReferenceError,
    )
  })

  test('un client inconnu répond introuvable', async () => {
    const { service } = setup({ client: null })
    await assert.rejects(service.get(commercial, 'client-1'), ClientNotFoundError)
    await assert.rejects(
      service.update(commercial, 'client-1', { city: 'Lille' }),
      ClientNotFoundError,
    )
    await assert.rejects(service.archive(commercial, 'client-1'), ClientNotFoundError)
    await assert.rejects(service.restore(commercial, 'client-1'), ClientNotFoundError)
  })
})

describe('archivage', () => {
  test('un client se range et se restaure', async () => {
    const { service, calls } = setup({ client: stored(new Date()) })
    await service.archive(commercial, 'client-1')
    await service.restore(commercial, 'client-1')
    assert.deepEqual(calls.archived, [true, false])
  })

  test('un client archivé ne se modifie plus, ni ses contacts', async () => {
    const { service, calls } = setup({ client: stored(new Date()) })
    for (const attempt of [
      service.update(commercial, 'client-1', { city: 'Lille' }),
      service.addContact(commercial, 'client-1', { name: 'Alex' } as never),
      service.updateContact(commercial, 'client-1', 'contact-1', { phone: null }),
      service.removeContact(commercial, 'client-1', 'contact-1'),
    ]) {
      await assert.rejects(attempt, ClientArchivedError)
    }
    assert.deepEqual([calls.updated, calls.contacts], [[], []])
  })

  test('un client archivé reste lisible', async () => {
    const { service } = setup({ client: stored(new Date()) })
    assert.ok((await service.get(commercial, 'client-1')).archivedAt)
  })
})

describe('contacts', () => {
  test('un contact s’ajoute, se modifie et se supprime', async () => {
    const { service, calls } = setup()
    const added = await service.addContact(commercial, 'client-1', {
      name: 'Alex',
      jobTitle: null,
      email: null,
      phone: null,
    })
    assert.equal(added.name, 'Alex')
    await service.updateContact(commercial, 'client-1', 'contact-1', { phone: '0102030405' })
    await service.removeContact(commercial, 'client-1', 'contact-1')
    assert.deepEqual(
      calls.contacts.map((call) => (call as unknown[])[0]),
      ['add', 'update', 'remove'],
    )
  })

  test('un contact ou un client inconnu répond introuvable', async () => {
    const { service } = setup()
    await assert.rejects(
      service.updateContact(commercial, 'client-1', 'autre', { phone: null }),
      ClientContactNotFoundError,
    )
    await assert.rejects(
      service.removeContact(commercial, 'client-1', 'autre'),
      ClientContactNotFoundError,
    )
    const missing = setup({ client: null }).service
    await assert.rejects(
      missing.addContact(commercial, 'client-1', { name: 'Alex' } as never),
      ClientNotFoundError,
    )
  })
})
