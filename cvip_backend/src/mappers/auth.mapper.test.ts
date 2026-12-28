import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fakeReq } from '../test-utils/http.ts'
import { ApiError } from '../utils/api-error.ts'
import { getAccountRequest, getAccountUpdate, getLogin, getPasswordChange } from './auth.mapper.ts'

const isValidation = (err: unknown) => err instanceof ApiError && err.code === 'VALIDATION_ERROR'

test('les mots de passe sont lus tels quels, espaces compris', () => {
  assert.equal(
    getLogin(fakeReq({ body: { email: 'camille@example.com', password: ' secret ' } })).password,
    ' secret ',
  )
  assert.deepEqual(
    getPasswordChange(fakeReq({ body: { current_password: 'a ', new_password: ' b' } })),
    {
      current: 'a ',
      next: ' b',
    },
  )
  assert.throws(
    () => getLogin(fakeReq({ body: { email: 'camille@example.com', password: '' } })),
    isValidation,
  )
})

test('un compte consultant exige un prénom et un nom', () => {
  const request = getAccountRequest(
    fakeReq({
      body: {
        email: 'alex@example.com',
        roles: ['consultant'],
        first_name: ' Alex ',
        last_name: 'Exemple',
      },
    }),
  )
  assert.deepEqual(request.consultant, { firstName: 'Alex', lastName: 'Exemple' })
  assert.throws(
    () =>
      getAccountRequest(fakeReq({ body: { email: 'alex@example.com', roles: ['consultant'] } })),
    isValidation,
  )
  assert.equal(
    getAccountRequest(fakeReq({ body: { email: 'rh@example.com', roles: ['hr'] } })).consultant,
    undefined,
  )
})

test('les rôles sont une liste non vide de rôles connus, sans doublon', () => {
  for (const roles of [[], ['superadmin'], ['hr', 'hr'], 'admin']) {
    assert.throws(
      () => getAccountRequest(fakeReq({ body: { email: 'x@example.com', roles } })),
      isValidation,
      JSON.stringify(roles),
    )
  }
})

test('une mise à jour de compte porte au moins un de ses champs', () => {
  assert.deepEqual(getAccountUpdate(fakeReq({ body: { active: false } })), { active: false })
  assert.deepEqual(
    getAccountUpdate(
      fakeReq({ body: { name: '  Alex   Commercial ', phone: '+33 6 00  00 00 00' } }),
    ),
    { name: 'Alex Commercial', phone: '+33 6 00 00 00 00' },
  )
  assert.deepEqual(getAccountUpdate(fakeReq({ body: { name: null, phone: '' } })), {
    name: null,
    phone: null,
  })
  assert.throws(() => getAccountUpdate(fakeReq({ body: { phone: 'appelez-moi' } })), isValidation)
  assert.throws(() => getAccountUpdate(fakeReq({ body: {} })), isValidation)
  assert.deepEqual(
    getAccountUpdate(
      fakeReq({ body: { roles: ['consultant'], first_name: 'Alex', last_name: 'Exemple' } }),
    ),
    { roles: ['consultant'], firstName: 'Alex', lastName: 'Exemple' },
  )
  assert.deepEqual(getAccountUpdate(fakeReq({ body: { first_name: 'Alex' } })), {
    firstName: 'Alex',
  })
  assert.deepEqual(getAccountUpdate(fakeReq({ body: { email: 'A@Example.com' } })), {
    email: 'a@example.com',
  })
  assert.throws(() => getAccountUpdate(fakeReq({ body: {} })), isValidation)
  assert.throws(() => getAccountUpdate(fakeReq({ body: { active: 'non' } })), isValidation)
})
