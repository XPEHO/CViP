/** Cleaning of what is pasted in a CV text: its bullets, whatever their sign, become a real list. */
import { Fragment, Node, Slice } from '@tiptap/pm/model'
import type { Schema } from '@tiptap/pm/model'
import { pastedBulletLength, pastedMarkdown, toRichText } from '@/services/rich-text'

/** Pasted plain text, with its paragraphs, lists, bold and italics. */
export function parsePastedText(text: string, schema: Schema): Slice {
  const document = Node.fromJSON(schema, toRichText(pastedMarkdown(text)))
  return Slice.maxOpen(document.content)
}

/** Pasted content whose paragraphs opened by a bullet sign, as Word writes them, are gathered in lists. */
export function listPastedBullets(slice: Slice): Slice {
  const blocks: Node[] = []
  let items: Node[] = []
  let found = false
  slice.content.forEach((block) => {
    const { bulletList, listItem, paragraph } = block.type.schema.nodes
    const length = block.type === paragraph ? pastedBulletLength(block.textContent) : 0
    if (length > 0) {
      found = true
      items.push(listItem!.create(null, block.copy(block.content.cut(length))))
      return
    }
    if (items.length > 0) blocks.push(bulletList!.create(null, items))
    items = []
    blocks.push(block)
  })
  if (!found) return slice
  if (items.length > 0) blocks.push(items[0]!.type.schema.nodes.bulletList!.create(null, items))
  return Slice.maxOpen(Fragment.from(blocks))
}
