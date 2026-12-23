import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frenchDate, initialsOf } from './share-text.ts'

test('initialsOf : première lettre du premier et du dernier mot', () => {
  assert.equal(initialsOf('Alice Client'), 'A. C.')
  assert.equal(initialsOf('  élodie de la Démo '), 'É. D.')
  assert.equal(initialsOf('Madone'), 'M.')
})

test('frenchDate : jour en toutes lettres, à l’heure française', () => {
  assert.equal(frenchDate(new Date('2027-01-31T23:30:00Z')), '1 février 2027')
})
