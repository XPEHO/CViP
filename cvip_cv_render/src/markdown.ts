/** Converts the limited Markdown of CV texts (paragraphs, bullet lists, bold, italics) to safe HTML. */

/** Escapes the characters that are significant in HTML. */
export const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

/** Inline formatting of an already escaped line: `**bold**` and `*italics*`. */
const inline = (line: string): string =>
  line.replaceAll(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replaceAll(/\*(.+?)\*/g, '<em>$1</em>')

// The text starts with a non-space: `\s+` and the text cannot share characters, so matching stays linear.
const BULLET = /^\s*[-*]\s+(\S.*)?$/

/** `<li>` element of an already converted list item. */
const listItem = (item: string): string => `<li>${item}</li>`

/** HTML of a Markdown text; any HTML in the source is escaped, never interpreted. */
export const markdownToHtml = (markdown: string): string => {
  const blocks: string[] = []
  let paragraph: string[] = []
  let list: string[] = []
  /** Closes the current paragraph or list and adds it to the blocks. */
  const flush = () => {
    if (paragraph.length > 0) blocks.push(`<p>${paragraph.join('<br>')}</p>`)
    if (list.length > 0) blocks.push(`<ul>${list.map(listItem).join('')}</ul>`)
    paragraph = []
    list = []
  }
  for (const raw of markdown.split(/\r?\n/)) {
    const line = inline(escapeHtml(raw))
    const bullet = BULLET.exec(raw)
    if (bullet) {
      if (paragraph.length > 0) flush()
      list.push(inline(escapeHtml(bullet[1] ?? '')))
    } else if (raw.trim() === '') {
      flush()
    } else {
      if (list.length > 0) flush()
      paragraph.push(line.trim())
    }
  }
  flush()
  return blocks.join('')
}
