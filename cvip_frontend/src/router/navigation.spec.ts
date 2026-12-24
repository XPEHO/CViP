import { describe, expect, it } from 'vitest'
import { currentOf, navigationFor } from './navigation'
import { RouteName } from './route-name'

/** Titles and labels of the menu of a user who may open these screens. */
const menu = (...names: RouteName[]) =>
  navigationFor((name) => names.includes(name)).map(({ title, entries }) => [
    title,
    ...entries.map(({ label }) => label),
  ])

describe('navigationFor', () => {
  it('range les pages du consultant sous « Compléter mon CV »', () => {
    expect(menu(RouteName.MyCv, RouteName.MySkills, RouteName.MyMissions)).toEqual([
      [null, 'Mon CV'],
      ['Compléter mon CV', 'Compétences', 'Mes missions'],
    ])
  })

  it('ne titre pas les domaines d’un menu court', () => {
    expect(menu(RouteName.Consultants, RouteName.Accounts, RouteName.Referentials)).toEqual([
      [null, 'Consultants'],
      [null, 'Comptes', 'Référentiels'],
    ])
  })

  it('titre les domaines d’un menu long', () => {
    expect(
      menu(
        RouteName.Consultants,
        RouteName.Clients,
        RouteName.Shares,
        RouteName.Accounts,
        RouteName.Referentials,
      ),
    ).toEqual([
      ['Commerce', 'Consultants', 'Clients et projets', 'Partages'],
      ['Administration', 'Comptes', 'Référentiels'],
    ])
  })
})

describe('currentOf', () => {
  it('distingue la page de l’entrée et une fiche de sa section', () => {
    expect(currentOf(RouteName.Clients, { name: RouteName.Clients, meta: {} })).toBe('page')
    expect(
      currentOf(RouteName.Clients, {
        name: RouteName.Client,
        meta: { section: RouteName.Clients },
      }),
    ).toBe('true')
    expect(currentOf(RouteName.Clients, { name: RouteName.Projects, meta: {} })).toBeUndefined()
  })
})
