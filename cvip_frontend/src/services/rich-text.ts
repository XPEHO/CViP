/** Conversion between the limited Markdown a CV text is saved in and the document of its editor. */
import { parseMarkdown } from 'cvip_cv_render/markdown'
import type { MdBlock, MdRun } from 'cvip_cv_render/markdown'

/** Node of an editor document, limited to what a CV text may hold. */
export interface RichNode {
  type?: string
  text?: string
  marks?: { type: string }[]
  content?: RichNode[]
}

/** Signs that open an item of a list in a text pasted from Word or a PDF. */
const PASTED_BULLET = /^[ \t\u00a0]*[•●▪◦‣○·§*–-][ \t\u00a0]+/

/** Text node of a run. */
const runNode = ({ text, bold, italic }: MdRun): RichNode => {
  if (!bold && !italic) return { type: 'text', text }
  return { type: 'text', text, marks: [{ type: bold ? 'bold' : 'italic' }] }
}

/** Paragraph node of some lines, a line break between them. */
const paragraphNode = (lines: MdRun[][]): RichNode => ({
  type: 'paragraph',
  content: lines.flatMap((line, i) => [
    ...(i > 0 ? [{ type: 'hardBreak' }] : []),
    // The editor refuses an empty text.
    ...line.filter(({ text }) => text !== '').map(runNode),
  ]),
})

/** Node of a block. */
const blockNode = (block: MdBlock): RichNode =>
  block.type === 'paragraph'
    ? paragraphNode(block.lines)
    : {
        type: 'bulletList',
        content: block.items.map((item) => ({
          type: 'listItem',
          content: [paragraphNode([item])],
        })),
      }

/** Document of the editor for a Markdown text. */
export const toRichText = (markdown: string): RichNode => {
  const blocks = parseMarkdown(markdown).map(blockNode)
  return { type: 'doc', content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }] }
}

/** Markdown sign of each format; a text holds one at most. */
const SIGNS = new Map([
  ['bold', '**'],
  ['italic', '*'],
])

/** Markdown of a piece of text; the blanks at its ends stay outside the signs. */
const markdownOfText = ({ text = '', marks = [] }: RichNode): string => {
  const sign = SIGNS.get(marks[0]?.type ?? '')
  const words = text.trim()
  if (!sign || !words) return text
  const start = text.indexOf(words)
  return `${text.slice(0, start)}${sign}${words}${sign}${text.slice(start + words.length)}`
}

/** Markdown of a paragraph, its line breaks written as `lineBreak`. */
const markdownOfParagraph = ({ content = [] }: RichNode, lineBreak: string): string =>
  content
    .map((node) => (node.type === 'hardBreak' ? lineBreak : markdownOfText(node)))
    .join('')
    .trim()

/** Markdown of a block; an item of a list holds on one line. */
const markdownOfBlock = (block: RichNode): string => {
  if (block.type !== 'bulletList') return markdownOfParagraph(block, '\n')
  return (block.content ?? [])
    .map(({ content = [] }) => content.map((line) => markdownOfParagraph(line, ' ')).join(' '))
    .filter(Boolean)
    .map((item) => `- ${item}`)
    .join('\n')
}

/** Markdown text of a document of the editor; its empty paragraphs are left out. */
export const toMarkdown = (document: RichNode): string =>
  (document.content ?? []).map(markdownOfBlock).filter(Boolean).join('\n\n')

/** Pasted plain text as Markdown: the signs of its lists, whatever they are, become those of a list. */
export const pastedMarkdown = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(PASTED_BULLET, '- '))
    .join('\n')

/** Length of the sign that makes a pasted paragraph an item of a list, 0 when it has none. */
export const pastedBulletLength = (text: string): number =>
  PASTED_BULLET.exec(text)?.[0].length ?? 0
