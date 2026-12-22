import { describe, expect, it } from 'vitest'
import { AVATAR_HUES, hueOf, initialsOf } from './person'

describe('initialsOf', () => {
  it.each([
    ['Camille Exemple', 'CE'],
    ['Marie-Claude Du Test', 'MC'],
    ['Dominique', 'DO'],
    ['victor.demo@example.org', 'VD'],
    ['rh@example.org', 'RH'],
    ['', ''],
  ])('%s donne %s', (name, initials) => {
    expect(initialsOf(name)).toBe(initials)
  })
})

describe('hueOf', () => {
  it('garde la même couleur pour la même personne', () => {
    expect(hueOf('Camille Exemple')).toBe(hueOf('Camille Exemple'))
    expect(hueOf('Camille Exemple')).toBeLessThan(AVATAR_HUES)
  })
})
