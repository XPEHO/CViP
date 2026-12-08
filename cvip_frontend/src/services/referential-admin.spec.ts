import { describe, expect, it } from 'vitest'
import {
  canonicalItems,
  distinctValues,
  optionalCell,
  referentialMessages,
  rowFilter,
  suggestFrom,
  synonymsById,
} from './referential-admin'
import type { ReferentialRow } from './referential-admin'

/** Fictitious item of a referential, active and canonical by default. */
function item(values: { id?: string; name?: string; merged_into_id?: string | null } = {}) {
  return { id: 's1', name: 'React', active: true, merged_into_id: null, ...values }
}

/** Fictitious table row. */
function row(values: Partial<ReferentialRow> = {}): ReferentialRow {
  return { id: 's1', name: 'Méthode Agile', cells: [], synonyms: [], active: true, ...values }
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

  it('cherche dans le nom, le détail, les cellules renseignées et les synonymes, sans casse ni accents', () => {
    const target = row({
      detail: 'Fonctionnelle',
      cells: [{ text: 'Méthodes' }, { text: 'Aucun', muted: true }],
      synonyms: ['Scrum'],
    })

    /** Whether the row passes the filter of the query. */
    const matches = (query: string) => rowFilter(query)(target)
    expect(matches('  ')).toBe(true)
    expect(matches('methode agile')).toBe(true)
    expect(matches('MÉTHODES')).toBe(true)
    expect(matches('fonctionnel')).toBe(true)
    expect(matches('scr')).toBe(true)
    // A placeholder of an empty cell is not a value.
    expect(matches('aucun')).toBe(false)
  })

  it('donne les valeurs renseignées, sans doublon et dans l’ordre alphabétique', () => {
    expect(distinctValues(['Méthodes', 'Front-end', null, 'Méthodes', ''])).toEqual([
      'Front-end',
      'Méthodes',
    ])
  })

  it('montre une valeur facultative ou, à défaut, un texte grisé', () => {
    expect(optionalCell('AWS')).toEqual({ text: 'AWS' })
    expect(optionalCell(null)).toEqual({ text: 'Aucun', muted: true })
    expect(optionalCell('', 'Aucune')).toEqual({ text: 'Aucune', muted: true })
  })

  it('suggère les valeurs connues qui contiennent la saisie, sans casse ni accents', async () => {
    const suggest = suggestFrom(() => ['Méthodes', 'Front-end', 'Back-end'])
    expect(await suggest('METHO')).toEqual(['Méthodes'])
    expect(await suggest('end')).toEqual(['Front-end', 'Back-end'])
  })

  it('accorde les messages au genre des éléments', () => {
    const feminine = referentialMessages('feminine')
    expect(feminine.created('Kafka')).toBe('« Kafka » est ajoutée au référentiel.')
    expect(feminine.saved('Kafka')).toBe('« Kafka » est enregistrée.')
    expect(feminine.disabled('Kafka')).toBe(
      '« Kafka » est désactivée : elle n’est plus proposée à la saisie des CV.',
    )
    expect(feminine.enabled('Kafka')).toBe('« Kafka » est réactivée.')
    expect(feminine.merged('ReactJS', 'React')).toBe('« ReactJS » est fusionnée dans « React ».')
    expect([feminine.status(true), feminine.status(false)]).toEqual(['Active', 'Désactivée'])

    const masculine = referentialMessages('masculine')
    expect(masculine.created('Énergie')).toBe('« Énergie » est ajouté au référentiel.')
    expect(masculine.disabled('Énergie')).toBe(
      '« Énergie » est désactivé : il n’est plus proposé à la saisie des CV.',
    )
    expect(masculine.merged('Energie', 'Énergie')).toBe(
      '« Energie » est fusionné dans « Énergie ».',
    )
    expect([masculine.status(true), masculine.status(false)]).toEqual(['Actif', 'Désactivé'])
  })
})
