import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError } from './api-error.ts'
import { parseBody, parseEmail, parseQueryOffset } from './validation.ts'

test('une adresse plausible est acceptée, nettoyée et mise en minuscules', () => {
  assert.equal(parseEmail('  Camille.Test@Example.ORG '), 'camille.test@example.org')
  assert.equal(parseEmail('a@b.c.d'), 'a@b.c.d')
})

test('une adresse sans domaine valide est refusée', () => {
  for (const value of [
    'camille',
    'camille@',
    '@example.org',
    'a@b',
    'a@b..c',
    'a@.b.c',
    'a b@c.d',
    42,
  ]) {
    assert.throws(() => parseEmail(value), { code: 'VALIDATION_ERROR' }, String(value))
  }
})

test('une adresse trop longue est refusée avant toute expression régulière', () => {
  assert.throws(() => parseEmail(`${'a'.repeat(250)}@b.cd`), { code: 'VALIDATION_ERROR' })
})

test('une entrée piégée est traitée en temps linéaire', () => {
  const start = performance.now()
  assert.throws(() => parseEmail(`a@${'b.'.repeat(120)}`))
  assert.throws(() => parseEmail(`a@${'.'.repeat(240)}`))
  assert.ok(performance.now() - start < 50)
})

const isValidation = (err: unknown) => err instanceof ApiError && err.code === 'VALIDATION_ERROR'

test('un champ texte ou nom borné refuse une valeur plus longue que sa limite', () => {
  const fields = { name: { type: 'name', max: 5 }, note: { type: 'text', max: 5 } } as const
  assert.deepEqual(parseBody({ name: ' Abc  d ', note: null }, fields), {
    name: 'Abc d',
    note: null,
  })
  assert.throws(() => parseBody({ name: 'Abcdef' }, fields), isValidation)
  assert.throws(() => parseBody({ note: 'Abcdef' }, fields), isValidation)
})

test('un champ personnalisé passe sa valeur et son nom à son propre contrôle', () => {
  const fields = {
    code: {
      type: 'custom',
      required: true,
      parse: (value: unknown, key: string) => `${key}:${String(value)}`,
    },
  } as const
  assert.deepEqual(parseBody({ code: 7 }, fields), { code: 'code:7' })
  assert.throws(() => parseBody({}, fields), isValidation)
})

test('le décalage d’une page est un entier positif ou nul, 0 par défaut', () => {
  assert.equal(parseQueryOffset(undefined), 0)
  assert.equal(parseQueryOffset('40'), 40)
  for (const value of ['-1', '1.5', 'x']) assert.throws(() => parseQueryOffset(value), isValidation)
})
