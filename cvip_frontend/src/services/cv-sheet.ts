/** What the page reads on a rendered CV: the section of the editor behind each block, and where its pages end. */
import type { CvSectionId } from '@/api/cv/cv.api'
import { editorSectionOf } from './version-draft'
import type { EditorSection } from './version-draft'

/** Section of the editor a block of the sheet belongs to, from the name the renderer gives it; `null` for the footer. */
export const sectionOfBlock = (block: Element): EditorSection | null => {
  const name = block.getAttribute('data-section')
  return name === null ? null : editorSectionOf(name as CvSectionId)
}

/** Place of a section on the sheet, in CSS pixels. */
export interface Zone {
  section: EditorSection
  top: number
  left: number
  width: number
  height: number
}

/** One zone per section: the blocks of a same section, one under the other, make a single one. */
export function mergeZones(blocks: readonly Zone[]): Zone[] {
  const zones = new Map<EditorSection, Zone>()
  for (const block of blocks) {
    const zone = zones.get(block.section)
    if (zone) zone.height = block.top + block.height - zone.top
    else zones.set(block.section, { ...block })
  }
  return [...zones.values()]
}

/** Height of the text of an A4 page, in CSS pixels, with the margins of the template (45 pt and 34.5 pt). */
const PAGE_TEXT = 1017
/** Top and bottom margins of the sheet, in CSS pixels. */
const MARGIN_TOP = 60
const MARGIN_BOTTOM = 46

/** Heights at which the pages of a sheet as wide as the paper end, estimated from its height on screen. */
export const pageEnds = (height: number): number[] => {
  const count = Math.max(1, Math.ceil((height - MARGIN_TOP - MARGIN_BOTTOM) / PAGE_TEXT))
  return Array.from({ length: count - 1 }, (_, i) => MARGIN_TOP + PAGE_TEXT * (i + 1))
}
