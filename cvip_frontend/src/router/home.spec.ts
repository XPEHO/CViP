import { describe, expect, it } from 'vitest'
import type { Capability, SessionUser } from '@/api/auth/auth.api'
import { canOpen, homeOf } from './home'
import { RouteName } from './route-name'

const userWith = (
  capabilities: Capability[],
  { consultant = false, mustChangePassword = false } = {},
): SessionUser => ({
  id: 'u1',
  email: 'camille@example.org',
  name: null,
  roles: consultant ? ['consultant'] : ['commercial'],
  consultant_id: consultant ? 'c1' : null,
  must_change_password: mustChangePassword,
  capabilities,
})

describe('homeOf', () => {
  it('envoie un consultant sur Mon CV', () => {
    expect(homeOf(userWith([], { consultant: true }))).toEqual({ name: RouteName.MyCv })
  })

  it('envoie qui lit tous les CV sur la liste des consultants', () => {
    expect(homeOf(userWith(['readAllCvs']))).toEqual({ name: RouteName.Consultants })
  })

  it('garde Mon CV pour un consultant qui cumule un autre rôle', () => {
    expect(homeOf(userWith(['readAllCvs'], { consultant: true }))).toEqual({
      name: RouteName.MyCv,
    })
  })

  it('impose d’abord le changement du mot de passe provisoire', () => {
    expect(homeOf(userWith([], { consultant: true, mustChangePassword: true }))).toEqual({
      name: RouteName.ChangePassword,
    })
  })
})

describe('canOpen', () => {
  it('ouvre un écran sans restriction à tout utilisateur connecté', () => {
    expect(canOpen(userWith([]), undefined)).toBe(true)
  })

  it('suit les droits envoyés par le serveur', () => {
    expect(canOpen(userWith(['manageAccounts']), 'manageAccounts')).toBe(true)
    expect(canOpen(userWith(['readAllCvs']), 'manageAccounts')).toBe(false)
  })

  it('réserve Mon CV à un utilisateur qui a un CV', () => {
    expect(canOpen(userWith([], { consultant: true }), 'ownCv')).toBe(true)
    expect(canOpen(userWith(['readAllCvs']), 'ownCv')).toBe(false)
  })
})
