import { describe, expect, it } from 'vitest'
import { mergeZones, pageEnds, sectionOfBlock } from './cv-sheet'

/** Block of a sheet as the renderer draws it. */
const block = (html: string): HTMLElement =>
  new DOMParser().parseFromString(html, 'text/html').body.querySelector<HTMLElement>(':scope > *')!

describe('sectionOfBlock', () => {
  it('rattache un bloc à la rubrique de l’éditeur qui le contient, et le pied de page à aucune', () => {
    expect(sectionOfBlock(block('<header data-section="summary"></header>'))).toBe('heading')
    expect(sectionOfBlock(block('<section data-section="education"></section>'))).toBe('training')
    expect(sectionOfBlock(block('<section data-section="experience"></section>'))).toBe(
      'experience',
    )
    expect(sectionOfBlock(block('<footer class="cv-foot"></footer>'))).toBeNull()
  })
})

describe('mergeZones', () => {
  it('réunit les blocs d’une même rubrique en une seule zone', () => {
    const at = { left: 10, width: 100 }
    expect(
      mergeZones([
        { section: 'heading', top: 0, height: 20, ...at },
        { section: 'heading', top: 30, height: 15, ...at },
        { section: 'skills', top: 50, height: 5, ...at },
      ]),
    ).toEqual([
      { section: 'heading', top: 0, height: 45, ...at },
      { section: 'skills', top: 50, height: 5, ...at },
    ])
  })
})

describe('pageEnds', () => {
  it('compte une page tant que le texte y tient, puis une fin par page', () => {
    expect(pageEnds(1000)).toEqual([])
    expect(pageEnds(1200)).toEqual([1077])
    expect(pageEnds(2200)).toHaveLength(2)
  })
})
