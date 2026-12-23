import { describe, expect, it } from 'vitest'
import type { DiffEntry } from '@/api/cv/cv.api'
import { DIFF_FIELD_LABELS, diffValue, entryLabel, gapText } from './version-diff'

/** Difference of a kind, on the item of this name. */
const gap = (kind: DiffEntry['kind'], values: Partial<DiffEntry> = {}): DiffEntry => ({
  id: 'e1',
  kind,
  ...values,
})

describe('version-diff', () => {
  it('nomme un écart par ce qui a changé, accordé en genre et en nombre', () => {
    expect(gapText('skills', gap('added', { name: 'Kafka' })).title).toBe('Compétence ajoutée')
    expect(gapText('education', gap('removed', { name: 'Master' })).title).toBe('Diplôme retiré')
    expect(gapText('summary', gap('modified')).title).toBe('Synthèse modifiée')
    expect(gapText('interests', gap('modified')).title).toBe('Centres d’intérêt modifiés')
    expect(gapText('skills', gap('modified', { name: 'Kafka' })).title).toBe(
      'Compétence modifiée, Kafka',
    )
  })

  it('distingue le texte réécrit d’une expérience de ses autres changements', () => {
    const name = 'Enseigne Alpha'
    const text = { field: 'description', before: 'a', after: 'b' } as const
    const end = { field: 'endDate', before: null, after: '2026-11-01' } as const
    expect(gapText('experiences', gap('modified', { name, changes: [text] })).title).toBe(
      'Texte modifié, Enseigne Alpha',
    )
    expect(gapText('experiences', gap('modified', { name, changes: [text, end] })).title).toBe(
      'Expérience modifiée, Enseigne Alpha',
    )
  })

  it('distingue par leur début deux expériences dans la même société', () => {
    const at = (start_date: string) =>
      gapText('experiences', gap('modified', { name: 'Enseigne Alpha', start_date })).subject
    expect(at('2023-03-01')).toBe('Expérience modifiée, Enseigne Alpha, 03/2023')
    expect(at('2025-02-01')).not.toBe(at('2023-03-01'))
  })

  it('résume sur une ligne ce que le CV maître a ajouté ou retiré', () => {
    const skill = gap('added', {
      name: 'Power BI',
      details: [
        { field: 'category', value: 'Data' },
        { field: 'level', value: '3' },
        { field: 'years', value: '2' },
      ],
    })
    expect(gapText('skills', skill).detail).toBe('Power BI, niveau 3/5, 2 ans')

    const experience = gap('added', {
      name: 'Enseigne Alpha',
      start_date: '2025-02-01',
      details: [
        { field: 'title', value: 'Product Owner' },
        { field: 'endDate', value: '2026-11-01' },
        { field: 'description', value: 'Texte.' },
      ],
    })
    expect(gapText('experiences', experience).detail).toBe(
      'Product Owner, Enseigne Alpha, 02/2025 – 11/2026',
    )
    expect(gapText('experiences', { ...experience, details: undefined }).detail).toBe(
      'Enseigne Alpha, 02/2025 – En cours',
    )
    expect(gapText('summary', gap('modified')).detail).toBeNull()
  })

  it('distingue deux écarts de même titre par l’élément qu’ils concernent', () => {
    expect(gapText('skills', gap('added', { name: 'Kafka' })).subject).toBe(
      'Compétence ajoutée, Kafka',
    )
    expect(gapText('skills', gap('modified', { name: 'Kafka' })).subject).toBe(
      'Compétence modifiée, Kafka',
    )
    expect(gapText('summary', gap('modified')).subject).toBe('Synthèse modifiée')
  })

  it('nomme les champs du CV comme son formulaire', () => {
    const { jobTitle, summary, company, title, startDate } = DIFF_FIELD_LABELS
    expect([jobTitle, summary, company, title, startDate]).toEqual([
      'Titre du CV',
      'Synthèse',
      'Entreprise',
      'Poste',
      'Début',
    ])
  })

  it('écrit une valeur comme sur le CV', () => {
    expect(diffValue('endDate', '2026-11-01')).toBe('11/2026')
    expect(diffValue('endDate', null)).toBe('En cours')
    expect(diffValue('level', '4')).toBe('Niveau 4/5')
    expect(diffValue('years', '1')).toBe('1 an')
    expect(diffValue('photoUrl', 'https://example.org/p.png')).toBe('Une photo')
    expect(diffValue('school', null)).toBe('—')
  })

  it('affiche le nom d’une langue plutôt que son code', () => {
    expect(entryLabel('languages', 'en')).toBe('Anglais')
    expect(entryLabel('skills', 'Node')).toBe('Node')
    expect(entryLabel('summary', undefined)).toBeNull()
  })
})
