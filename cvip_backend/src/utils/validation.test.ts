import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseEmail } from './validation.ts'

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
