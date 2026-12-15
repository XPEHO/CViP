import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isUniqueViolation, pgConstraint, pgErrorCode } from './pg-error.ts'

test('pgErrorCode lit le code d’une erreur brute ou enveloppée par TypeORM', () => {
  assert.equal(pgErrorCode({ code: '23505' }), '23505')
  assert.equal(pgErrorCode({ driverError: { code: '23503' } }), '23503')
  assert.equal(pgErrorCode(new Error('autre')), undefined)
  assert.equal(pgErrorCode(null), undefined)
  assert.equal(isUniqueViolation({ driverError: { code: '23505' } }), true)
})

test('pgConstraint lit le nom de la contrainte d’une erreur brute ou enveloppée', () => {
  assert.equal(pgConstraint({ constraint: 'client_siret_key' }), 'client_siret_key')
  assert.equal(pgConstraint({ driverError: { constraint: 'client_name_key' } }), 'client_name_key')
  assert.equal(pgConstraint({ code: '23505' }), undefined)
  assert.equal(pgConstraint('texte'), undefined)
})
