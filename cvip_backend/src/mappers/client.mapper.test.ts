import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fakeReq } from '../test-utils/http.ts'
import { ApiError } from '../utils/api-error.ts'
import {
  getClientChange,
  getClientFilter,
  getClientInput,
  getContactChange,
  getContactInput,
} from './client.mapper.ts'

const isValidation = (err: unknown) => err instanceof ApiError && err.code === 'VALIDATION_ERROR'

const body = (value: unknown) => fakeReq({ body: value })

test('getClientInput normalise le nom, le SIRET, le domaine et l’adresse', () => {
  const sectorId = randomUUID()
  assert.deepEqual(
    getClientInput(
      body({
        name: '  Banque   Ouest SA ',
        siret: '123 456 789 00012',
        sector_id: sectorId.toUpperCase(),
        address: ' 1 rue  Exemple ',
        postal_code: '44000',
        city: 'Nantes',
        country: 'France',
        email_domain: '@Banque-Ouest.FR',
      }),
    ),
    {
      name: 'Banque Ouest SA',
      siret: '12345678900012',
      sectorId,
      address: '1 rue Exemple',
      postalCode: '44000',
      city: 'Nantes',
      country: 'France',
      emailDomain: 'banque-ouest.fr',
      citationRule: 'citable',
      anonymizedLabel: null,
    },
  )
})

test('getClientInput ne demande que le nom : le reste vaut null', () => {
  assert.deepEqual(getClientInput(body({ name: 'Client Exemple' })), {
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
  })
  const ownerId = randomUUID()
  assert.equal(getClientInput(body({ name: 'Client', owner_id: ownerId })).ownerId, ownerId)
})

test('getClientInput refuse un nom vide, un SIRET ou un domaine invalide, un champ inconnu', () => {
  for (const invalid of [
    {},
    { name: '   ' },
    { name: 'Client', siret: '1234567890001' },
    { name: 'Client', siret: '1234567890001A' },
    { name: 'Client', email_domain: 'pas un domaine' },
    { name: 'Client', email_domain: 'sans-point' },
    { name: 'Client', sector_id: 'pas-un-uuid' },
    { name: 'Client', owner_id: null },
    { name: 'Client', inconnu: true },
    { name: 'x'.repeat(201) },
  ]) {
    assert.throws(() => getClientInput(body(invalid)), isValidation, JSON.stringify(invalid))
  }
  assert.throws(() => getClientInput(body(null)), isValidation)
})

test('getClientChange ne garde que les champs présents, null efface un champ facultatif', () => {
  assert.deepEqual(getClientChange(body({ city: 'Lille', siret: null, email_domain: '' })), {
    city: 'Lille',
    siret: null,
    emailDomain: null,
  })
  assert.throws(() => getClientChange(body({})), isValidation)
  assert.throws(() => getClientChange(body({ name: null })), isValidation)
  assert.throws(() => getClientChange(body({ name: ' ' })), isValidation)
})

test('getContactInput exige un nom et valide l’e-mail et le téléphone', () => {
  assert.deepEqual(
    getContactInput(
      body({
        name: ' Alex  Exemple ',
        job_title: 'Responsable achats',
        email: 'Alex@Client.Example',
        phone: '+33 1 23 45 67 89',
      }),
    ),
    {
      name: 'Alex Exemple',
      jobTitle: 'Responsable achats',
      email: 'alex@client.example',
      phone: '+33 1 23 45 67 89',
    },
  )
  assert.deepEqual(getContactInput(body({ name: 'Alex' })), {
    name: 'Alex',
    jobTitle: null,
    email: null,
    phone: null,
  })
  for (const invalid of [
    {},
    { name: '' },
    { name: 'Alex', email: 'pas-un-email' },
    { name: 'Alex', phone: 'abc' },
    { name: 'Alex', inconnu: 1 },
  ]) {
    assert.throws(() => getContactInput(body(invalid)), isValidation, JSON.stringify(invalid))
  }
})

test('getContactChange ne garde que les champs présents et refuse un corps vide', () => {
  assert.deepEqual(getContactChange(body({ phone: null, job_title: 'DSI' })), {
    phone: null,
    jobTitle: 'DSI',
  })
  assert.throws(() => getContactChange(body({})), isValidation)
  assert.throws(() => getContactChange(body({ name: null })), isValidation)
})

test('getClientFilter lit q, sector_id, mine, include_archived, limit et offset', () => {
  const sectorId = randomUUID()
  assert.deepEqual(
    getClientFilter(
      fakeReq({
        query: { q: ' banque ', sector_id: sectorId, mine: 'true', include_archived: 'false' },
      }),
    ),
    { q: 'banque', sectorId, mine: true, includeArchived: false, limit: 50, offset: 0 },
  )
  assert.deepEqual(getClientFilter(fakeReq({ query: { limit: '10', offset: '20' } })), {
    q: undefined,
    sectorId: undefined,
    mine: undefined,
    includeArchived: undefined,
    limit: 10,
    offset: 20,
  })
  assert.throws(() => getClientFilter(fakeReq({ query: { mine: 'oui' } })), isValidation)
  assert.throws(() => getClientFilter(fakeReq({ query: { sector_id: 'x' } })), isValidation)
  for (const query of [{ limit: '0' }, { limit: '201' }, { offset: '-1' }, { offset: 'x' }]) {
    assert.throws(() => getClientFilter(fakeReq({ query })), isValidation, JSON.stringify(query))
  }
})
