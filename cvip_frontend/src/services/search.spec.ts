import { describe, expect, it } from 'vitest'
import { searchGroups } from './search'

const groups = [
  {
    title: 'Consultants',
    entries: ['Inès Modèle', 'Camille Exemple', 'Hugo Démo', 'Paul Démo', 'Zoé Démo'].map(
      (title) => ({ key: title, title, detail: title === 'Hugo Démo' ? 'Développeur Java' : '' }),
    ),
  },
  { title: 'Aller à', entries: [{ key: 'home', title: 'Accueil' }] },
]

/** Titles found, by group. */
const found = (query: string) =>
  searchGroups(groups, query).map(({ title, entries }) => [
    title,
    ...entries.map((entry) => entry.title),
  ])

describe('searchGroups', () => {
  it('montre trois lignes par groupe avant toute saisie', () => {
    expect(found('')).toEqual([
      ['Consultants', 'Inès Modèle', 'Camille Exemple', 'Hugo Démo'],
      ['Aller à', 'Accueil'],
    ])
  })

  it('cherche dans le titre et le détail, sans tenir compte des accents ni de la casse', () => {
    expect(found('INES')).toEqual([['Consultants', 'Inès Modèle']])
    expect(found('java')).toEqual([['Consultants', 'Hugo Démo']])
  })

  it('en montre cinq au plus une fois la saisie faite, et retire les groupes vides', () => {
    expect(found('e')[0]).toHaveLength(6)
    expect(found('rien de tel')).toEqual([])
  })
})
