import { describe, expect, it } from 'vitest'
import { blocksToHtml, parseMarkdown } from 'cvip_cv_render/markdown'
import { pastedBulletLength, pastedMarkdown, toMarkdown, toRichText } from './rich-text'

/** Text as drawn on the CV. */
const drawn = (markdown: string) => blocksToHtml(parseMarkdown(markdown))

describe('texte mis en forme', () => {
  it('ouvre un texte enregistré avec sa mise en forme', () => {
    expect(toRichText('Du **gras** et de l’*italique*\nsuite\n\n- un\n- deux')).toEqual({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Du ' },
            { type: 'text', text: 'gras', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' et de l’' },
            { type: 'text', text: 'italique', marks: [{ type: 'italic' }] },
            { type: 'hardBreak' },
            { type: 'text', text: 'suite' },
          ],
        },
        {
          type: 'bulletList',
          content: ['un', 'deux'].map((text) => ({
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
          })),
        },
      ],
    })
    expect(toRichText('')).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })

  it.each([
    'Une phrase.',
    'Intro :\n- un\n- deux\nsuite de deux',
    'A\nB\n\n**C** d *e*\n\n- **f** g',
    '- un\n\n- autre liste\n\nFin',
    'Signes < & > "seuls"',
  ])('garde le même rendu de CV après un aller-retour : %j', (markdown) => {
    expect(drawn(toMarkdown(toRichText(markdown)))).toBe(drawn(markdown))
  })

  it('laisse les espaces hors des signes et oublie les paragraphes vides', () => {
    expect(
      toMarkdown({
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: ' gras ', marks: [{ type: 'bold' }] },
              { type: 'text', text: 'puis' },
            ],
          },
          { type: 'paragraph' },
          { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] },
        ],
      }),
    ).toBe('**gras** puis')
  })

  it('reconnaît les puces d’un texte collé de Word ou d’un PDF', () => {
    expect(pastedMarkdown('Missions\r\n• un\n·\u00a0\u00a0deux\n– trois')).toBe(
      'Missions\n- un\n- deux\n- trois',
    )
    expect(pastedBulletLength('·\u00a0 deux')).toBe(3)
    expect(pastedBulletLength('-20 % de délai')).toBe(0)
  })
})
