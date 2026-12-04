import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

// The configuration is read at import time: it needs a database URL, never used here.
process.env.DATABASE_URL ??= 'postgres://test:test@localhost:5432/test'
const { MIN_JWT_SECRET_LENGTH, readJwtSecret } = await import('./env.ts')

describe('JWT_SECRET', () => {
  test('est obligatoire en production', () => {
    assert.throws(() => readJwtSecret({ NODE_ENV: 'production' }), /JWT_SECRET/)
  })

  test('est tiré au hasard hors production quand il manque', () => {
    const first = readJwtSecret({})
    assert.ok(first.length >= MIN_JWT_SECRET_LENGTH)
    assert.notEqual(readJwtSecret({}), first)
  })

  test('refuse un secret trop court, même hors production', () => {
    const short = 'x'.repeat(MIN_JWT_SECRET_LENGTH - 1)
    assert.throws(() => readJwtSecret({ JWT_SECRET: short }), /trop court/)
    assert.throws(() => readJwtSecret({ JWT_SECRET: short, NODE_ENV: 'production' }), /trop court/)
  })

  test('accepte un secret assez long', () => {
    const secret = 'x'.repeat(MIN_JWT_SECRET_LENGTH)
    assert.equal(readJwtSecret({ JWT_SECRET: secret, NODE_ENV: 'production' }), secret)
  })
})
