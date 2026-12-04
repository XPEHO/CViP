import { test } from 'node:test'
import assert from 'node:assert/strict'
import jsonwebtoken from 'jsonwebtoken'

// The configuration is read at import time: it needs a database URL, never used here.
process.env.DATABASE_URL ??= 'postgres://test:test@localhost:5432/test'
const secret = 'secret-de-test-assez-long-pour-la-politique'
process.env.JWT_SECRET = secret
const { readPayload, signPayload } = await import('./secrets.ts')

test('un jeton signé par l’application est lu', () => {
  assert.equal(readPayload(signPayload({ sub: 'u1' }, '1h'))?.sub, 'u1')
})

test('un jeton expiré est refusé', () => {
  assert.equal(readPayload(signPayload({ sub: 'u1' }, '-1s')), null)
})

test('un jeton signé avec un autre algorithme est refusé, même avec le bon secret', () => {
  // Token forged on purpose with the test secret to check it is refused: not a credential.
  // nosemgrep: javascript.jsonwebtoken.security.jwt-hardcode.hardcoded-jwt-secret
  const token = jsonwebtoken.sign({ sub: 'u1' }, secret, { algorithm: 'HS512', expiresIn: '1h' })
  assert.equal(readPayload(token), null)
})

test('un jeton non signé est refusé', () => {
  // Unsigned token forged on purpose to check it is refused: the empty key is no credential.
  // nosemgrep: javascript.jsonwebtoken.security.jwt-hardcode.hardcoded-jwt-secret
  const token = jsonwebtoken.sign({ sub: 'u1' }, '', { algorithm: 'none' })
  assert.equal(readPayload(token), null)
})
