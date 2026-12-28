import { describe, expect, it } from 'vitest'
import { canonicalItems, distinctValues, rowFilter, synonymsById } from './referential-admin'
import type { ReferentialRow } from './referential-admin'

/** Fictitious item of a referential, active and canonical by default. */
function item(values: { id?: string; name?: string; merged_into_id?: string | null } = {}) {
  return { id: 's1', name: 'React', active: true, merged_into_id: null, ...values }
}

/** Fictitious table row. */
function row(values: Partial<ReferentialRow> = {}): ReferentialRow {
  return {
    id: 's1',
    name: 'Méthode Agile',
    cells: [],
    synonyms: [],
    consultants: 0,
    active: true,
    flags: [],
    ...values,
  }
}

describe('referential-admin', () => {
  it('garde les éléments canoniques et rattache chaque doublon fusionné comme synonyme', () => {
    const items = [
      item(),
      item({ id: 's2', name: 'ReactJS', merged_into_id: 's1' }),
      item({ id: 's3', name: 'Kafka' }),
      item({ id: 's4', name: 'React.js', merged_into_id: 's1' }),
    ]

    expect(canonicalItems(items).map((value) => value.name)).toEqual(['React', 'Kafka'])
    const synonyms = synonymsById(items, (value) => value.name)
    expect(synonyms.get('s1')).toEqual(['ReactJS', 'React.js'])
    expect(synonyms.get('s3')).toBeUndefined()
  })

  it('cherche dans le nom, les cellules renseignées et les synonymes, sans casse ni accents', () => {
    const target = row({
      cells: [{ text: 'Méthodes' }, { text: 'Sans catégorie', missing: true }],
      synonyms: ['Scrum'],
    })

    /** Whether the row passes the filter of the query. */
    const matches = (query: string) => rowFilter(query, '')(target)
    expect(matches('  ')).toBe(true)
    expect(matches('methode agile')).toBe(true)
    expect(matches('MÉTHODES')).toBe(true)
    expect(matches('scr')).toBe(true)
    // The word that flags an empty cell is not a value.
    expect(matches('catégorie')).toBe(false)
  })

  it('ne garde que les lignes du filtre choisi', () => {
    expect(rowFilter('', 'off')(row({ flags: ['off'] }))).toBe(true)
    expect(rowFilter('', 'off')(row())).toBe(false)
  })

  it('donne les valeurs renseignées, sans doublon et dans l’ordre alphabétique', () => {
    expect(distinctValues(['Méthodes', 'Front-end', null, 'Méthodes', ''])).toEqual([
      'Front-end',
      'Méthodes',
    ])
  })
})
