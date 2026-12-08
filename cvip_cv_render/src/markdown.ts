/** Limited Markdown of the CV texts (paragraphs, bullet lists, bold, italics): parsed into blocks, drawn as safe HTML. */

/** Piece of text with its inline formatting. */
export interface MdRun {
  text: string
  bold?: true
  italic?: true
}

/** Block of a Markdown text: a paragraph (one entry per line) or a bullet list (one entry per item). */
export type MdBlock = { type: 'paragraph'; lines: MdRun[][] } | { type: 'list'; items: MdRun[][] }

/** Escapes the characters that are significant in HTML. */
export const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

// The text starts with a non-space: `\s+` and the text cannot share characters, so matching stays linear.
const BULLET = /^\s*[-*]\s+(\S.*)?$/

/** `**bold**` or `*italics*`, never nested. */
const EMPHASIS = /\*\*(.+?)\*\*|\*(.+?)\*/g

/** Runs of one line: `**bold**` and `*italics*` become formatted runs, the rest stays plain text. */
const parseInline = (line: string): MdRun[] => {
  const runs: MdRun[] = []
  let last = 0
  for (const match of line.matchAll(EMPHASIS)) {
    if (match.index > last) runs.push({ text: line.slice(last, match.index) })
    const [, bold, italic] = match
    runs.push(
      bold === undefined ? { text: italic ?? '', italic: true } : { text: bold, bold: true },
    )
    last = match.index + match[0].length
  }
  if (last < line.length) runs.push({ text: line.slice(last) })
  return runs
}

/** Blocks of a Markdown text; any HTML in the source stays plain text. */
export const parseMarkdown = (markdown: string): MdBlock[] => {
  const blocks: MdBlock[] = []
  let paragraph: string[] = []
  let list: string[] = []
  /** Closes the current paragraph or list and adds it to the blocks. */
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', lines: paragraph.map(parseInline) })
    if (list.length > 0) blocks.push({ type: 'list', items: list.map(parseInline) })
    paragraph = []
    list = []
  }
  for (const raw of markdown.split(/\r?\n/)) {
    const bullet = BULLET.exec(raw)
    if (bullet) {
      if (paragraph.length > 0) flush()
      list.push(bullet[1] ?? '')
    } else if (raw.trim() === '') {
      flush()
    } else if (list.length > 0) {
      // A line right after an item continues it (a lazy continuation, as in CommonMark): text pasted from a PDF
      // breaks its items where the PDF wrapped them.
      list[list.length - 1] = `${list.at(-1)} ${raw.trim()}`.trim()
    } else {
      paragraph.push(raw.trim())
    }
  }
  flush()
  return blocks
}

/** HTML of runs, every text escaped. */
const runsToHtml = (runs: MdRun[]): string =>
  runs
    .map(({ text, bold, italic }) => {
      const html = escapeHtml(text)
      if (bold) return `<strong>${html}</strong>`
      return italic ? `<em>${html}</em>` : html
    })
    .join('')

/** HTML list item of a bullet. */
const itemToHtml = (item: MdRun[]): string => `<li>${runsToHtml(item)}</li>`

/** HTML of parsed blocks. */
export const blocksToHtml = (blocks: MdBlock[]): string =>
  blocks
    .map((block) =>
      block.type === 'paragraph'
        ? `<p>${block.lines.map(runsToHtml).join('<br>')}</p>`
        : `<ul>${block.items.map(itemToHtml).join('')}</ul>`,
    )
    .join('')
