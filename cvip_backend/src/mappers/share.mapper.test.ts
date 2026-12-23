import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_SHARE_RECIPIENTS } from '../services/share.service.ts'
import { fakeReq } from '../test-utils/http.ts'
import { ApiError } from '../utils/api-error.ts'
import { getAcceptance, getRequesterForm, getShareExpiry, getShareRequest } from './share.mapper.ts'

const isValidation = (err: unknown) => err instanceof ApiError && err.code === 'VALIDATION_ERROR'

test('getShareRequest : 30 jours par défaut, 90 au plus, téléchargement explicite', () => {
  const recipient = { name: 'Alex Client', email: 'alex@client.example' }
  assert.deepEqual(getShareRequest(fakeReq({ body: { recipients: [recipient] } })), {
    recipients: [recipient],
    expiresInDays: 30,
    allowDownload: false,
  })
  assert.equal(
    getShareRequest(fakeReq({ body: { recipients: [recipient], allow_download: 'yes' } }))
      .allowDownload,
    false,
  )
  for (const invalid of [
    { recipients: [] },
    { recipients: [recipient], expires_in_days: 91 },
    { recipients: [{ name: 'Alex', email: 'pas-un-email' }] },
    { recipients: Array.from({ length: MAX_SHARE_RECIPIENTS + 1 }, () => recipient) },
  ]) {
    assert.throws(
      () => getShareRequest(fakeReq({ body: invalid })),
      isValidation,
      JSON.stringify(invalid),
    )
  }
})

test('getShareExpiry : une date ISO, rien d’autre', () => {
  const expires_at = '2026-07-01T10:00:00.000Z'
  assert.equal(getShareExpiry(fakeReq({ body: { expires_at } })).toISOString(), expires_at)
  for (const body of [{}, { expires_at: 'demain' }, { expires_at, days: 3 }]) {
    assert.throws(() => getShareExpiry(fakeReq({ body })), isValidation)
  }
})

test('getAcceptance : la même date que le partage, ou une durée', () => {
  assert.equal(getAcceptance(fakeReq({})), null)
  assert.equal(getAcceptance(fakeReq({ body: { expires_in_days: 7 } })), 7)
  assert.throws(() => getAcceptance(fakeReq({ body: { expires_in_days: 0 } })), isValidation)
})

test('getRequesterForm : la personne, ou la saisie et un message par champ refusé', () => {
  const body = { name: ' Emma  Cliente ', email: 'Emma@Client.example', company: 'Banque' }
  assert.deepEqual(getRequesterForm(fakeReq({ body })), {
    requester: { name: 'Emma Cliente', email: 'emma@client.example', company: 'Banque' },
  })
  const refused = getRequesterForm(fakeReq({ body: { ...body, email: 'emma', company: ['x'] } }))
  assert.deepEqual(refused, {
    values: { name: 'Emma Cliente', email: 'emma', company: '' },
    errors: { email: 'Indiquez un e-mail valide.', company: 'Indiquez votre société.' },
  })
})
