import { describe, expect, it } from 'vitest'
import { SECTION_LABELS } from '@/api/cv/cv.api'
import {
  DIFF_KIND_LABELS,
  diffText,
  DIFF_KIND_MARKS,
  DIFF_SECTION_LABELS,
  entryLabel,
} from './version-diff'

describe('version-diff', () => {
  it('distingue chaque nature d’écart par un mot et un signe, pas par la seule couleur', () => {
    expect(DIFF_KIND_LABELS.added).toBe('Ajouté au CV maître')
    expect(DIFF_KIND_LABELS.modified).toBe('Modifié dans le CV maître')
    expect(DIFF_KIND_LABELS.removed).toBe('Supprimé du CV maître')
    const marks = Object.values(DIFF_KIND_MARKS)
    expect(new Set(marks).size).toBe(3)
  })

  it('nomme chaque rubrique en français', () => {
    expect(DIFF_SECTION_LABELS.experiences).toBe('Expériences')
    // The sections of the CV are worded once.
    expect(DIFF_SECTION_LABELS.sectors).toBe(SECTION_LABELS.sectors)
    expect(DIFF_SECTION_LABELS.identity).toBe('Identité')
  })

  it('affiche le nom d’une langue plutôt que son code, et la rubrique seule pour une valeur unique', () => {
    expect(entryLabel('languages', 'en')).toMatch(/anglais/i)
    expect(entryLabel('skills', 'Node')).toBe('Node')
    expect(entryLabel('summary', undefined)).toBeNull()
  })

  it('compare deux textes mot à mot, le CV maître étant la source', () => {
    expect(diffText('Vue.js, PostgreSQL', 'Vue.js, PostgreSQL, Excel').segments).toEqual([
      { kind: 'same', text: 'Vue.js, PostgreSQL' },
      { kind: 'added', text: ', Excel' },
    ])
    expect(diffText('Dev', 'Tech lead').segments).toEqual([
      { kind: 'removed', text: 'Dev' },
      { kind: 'added', text: 'Tech lead' },
    ])
    expect(diffText(null, 'Full-Stack').segments).toEqual([{ kind: 'added', text: 'Full-Stack' }])
  })

  it('garde le début et la fin inchangés et ne compare que le milieu', () => {
    const { segments } = diffText('un deux trois quatre cinq', 'un deux TROIS quatre cinq')
    expect(segments.map((s) => s.kind)).toEqual(['same', 'removed', 'added', 'same'])
  })

  it('donne les deux valeurs entières quand le texte est presque entièrement réécrit', () => {
    const { mode, segments } = diffText(
      'Tech lead Vue.js – secteur bancaire',
      'Développeuse full-stack Vue / Node',
    )
    expect(mode).toBe('replaced')
    expect(segments).toEqual([
      { kind: 'removed', text: 'Tech lead Vue.js – secteur bancaire' },
      { kind: 'added', text: 'Développeuse full-stack Vue / Node' },
    ])
  })

  it('compare deux textes ligne à ligne dès que l’un en a plusieurs', () => {
    const { mode, segments } = diffText('- a\n- b', '- a\n- b\n- c')
    expect(mode).toBe('lines')
    expect(segments).toEqual([
      { kind: 'same', text: '- a' },
      { kind: 'same', text: '- b' },
      { kind: 'added', text: '- c' },
    ])
    expect(diffText('- a\n- b', '- a').segments.at(-1)).toEqual({ kind: 'removed', text: '- b' })
  })
})
