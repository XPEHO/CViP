/** Decisions of a commercial on the differences with the master CV: taking them into a version, or settling them. */
import type { CvContent, CvDocument, CvExperience } from 'cvip_cv_render/document'
import { VersionGapChangedError } from './cv.errors.ts'
import {
  LIST_SECTIONS,
  alignedItems,
  diffVersion,
  experienceLabel,
  itemsFor,
  masterChanges,
  nameKey,
} from './version-diff.ts'
import type { ComparedVersion, FieldValues, KeyedItem, MasterChange } from './version-diff.ts'

/** Outcome of the differences taken: the new document and the categories no longer put forward. */
export interface TakenGaps extends CvDocument {
  removedCategories: string[]
}

/** Values the master CV changed; the identifier of a category goes with its name. */
const changedValues = ({ fields, master }: MasterChange): FieldValues => {
  const values = Object.fromEntries(fields.map((field) => [field, master[field]]))
  const { categoryId } = master as { categoryId?: string }
  return {
    ...values,
    ...(fields.includes('category') && categoryId && { categoryId }),
  } as FieldValues
}

/** Place of a new item: after the skills of its category, otherwise after the item that precedes it in the master CV. */
const placeOf = (change: MasterChange, items: KeyedItem[], order: string[]): number => {
  if (change.section === 'skills') {
    const last = items.findLastIndex((item) => item.values.category === change.master.category)
    return last < 0 ? items.length : last + 1
  }
  const preceding = order.slice(0, order.indexOf(change.key ?? '')).reverse()
  const anchor = preceding.find((key) => items.some((item) => item.key === key))
  return anchor === undefined ? 0 : items.findIndex((item) => item.key === anchor) + 1
}

/** Whether a new experience takes the place of a masked one in the same company: shown, it would reveal what was masked. */
const replacesMasked = (change: MasterChange, items: KeyedItem[], order: string[]): boolean => {
  if (change.section !== 'experiences') return false
  const label = experienceLabel(change.master as unknown as CvExperience)
  return items.some(({ key, values }) => {
    const held = values as unknown as CvExperience
    return held.hidden && !order.includes(key) && nameKey(experienceLabel(held)) === nameKey(label)
  })
}

/** Content with one change of the master CV applied; its other values, masking and order are kept. */
const applyChange = (
  content: CvContent,
  change: MasterChange,
  master: CvContent,
  source: CvContent,
): CvContent => {
  const list = LIST_SECTIONS[change.section]
  if (!list) return { ...content, ...changedValues(change) } as CvContent
  const items = itemsFor(change, list, content, source)
  const { key, kind } = change
  if (kind === 'removed')
    return list.write(
      content,
      items.filter((item) => item.key !== key),
    )
  const index = items.findIndex((item) => item.key === key)
  if (index < 0) {
    const now = alignedItems(change.section, list.read(master), list.read(source))
    const order = now.map((item) => item.key)
    const masked = replacesMasked(change, items, order) ? { hidden: true } : {}
    const added = { key: key ?? '', values: { ...change.master, ...masked } }
    return list.write(content, items.toSpliced(placeOf(change, items, order), 0, added))
  }
  const others = items.toSpliced(index, 1)
  const { category } = change.master
  if (
    change.section === 'skills' &&
    change.fields.includes('category') &&
    others.some(({ values }) => values.category === category)
  ) {
    // Left in place, it could bring its new category up with it: the categories follow the order of their skills.
    const moved = { key: key ?? '', values: { ...items[index]?.values, ...changedValues(change) } }
    return list.write(content, others.toSpliced(placeOf(change, others, []), 0, moved))
  }
  return list.write(
    content,
    items.map((item, i) =>
      i === index ? { ...item, values: { ...item.values, ...changedValues(change) } } : item,
    ),
  )
}

/**
 * New name of a category that no shown skill carries any more: the one its identifier now goes by. A category
 * merged into another, or emptied, has none.
 */
const renamedTo = (category: string, before: CvContent, after: CvContent): string | null => {
  const id = before.skills.find((skill) => skill.category === category)?.categoryId
  if (!id) return null
  // A skill left without a category may still carry the identifier of the one it had.
  const held = after.skills.find(
    (skill) => skill.categoryId === id && skill.category && !skill.hidden,
  )
  return held?.category ?? null
}

/** Version with the given differences taken from the master CV; `VersionGapChangedError` when one no longer exists. */
export const takeGaps = (
  master: CvContent,
  source: CvContent,
  version: CvDocument,
  ids: string[],
): TakenGaps => {
  const changes = new Map(masterChanges(master, source).map((change) => [change.id, change]))
  if (ids.some((id) => !changes.has(id))) throw new VersionGapChangedError()
  const wanted = new Set(ids)
  const content = [...changes.values()]
    .filter((change) => wanted.has(change.id))
    .reduce((current, change) => applyChange(current, change, master, source), version.content)
  const shown = new Set(content.skills.filter((skill) => !skill.hidden).map((s) => s.category))
  const { featuredCategories } = version.layout
  // A tile follows its category under its new name.
  const tiles = featuredCategories.map((category) =>
    shown.has(category) ? category : (renamedTo(category, version.content, content) ?? category),
  )
  return {
    content,
    layout: {
      ...version.layout,
      featuredCategories: [...new Set(tiles)].filter((category) => shown.has(category)),
    },
    removedCategories: tiles.filter((category) => !shown.has(category)),
  }
}

/**
 * Master content the version is now compared to, once the given differences are decided, taken or not: each comes
 * back only if the master CV changes again there. An unknown one is ignored, the master CV having changed meanwhile.
 */
export const settleGaps = (master: CvContent, source: CvContent, ids: string[]): CvContent => {
  const settled = new Set(ids)
  return masterChanges(master, source)
    .filter((change) => settled.has(change.id))
    .reduce((current, change) => applyChange(current, change, master, source), source)
}

/** Whether the master CV, or the referential behind it, changed something the version has yet to take or refuse. */
export const isOutdated = (master: CvContent, version: ComparedVersion): boolean =>
  diffVersion(master, version).length > 0
