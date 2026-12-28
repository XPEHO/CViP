/** Differences between a version and the master CV, minus those decided since the last save. */
import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import { getVersionDiff, resyncVersion } from '@/api/cv/cv.api'
import type { DiffSection } from '@/api/cv/cv.api'
import type { VersionDraft } from '@/services/version-draft'

/** Differences of the version `id()`; its draft holds the decisions until they are saved. */
export function useVersionGaps(id: () => string, draft: Ref<VersionDraft | null>) {
  const read = ref<DiffSection[]>([])
  /** Whether the differences have been read, found or not. */
  const loaded = ref(false)

  // On its own: typing changes the draft, not its decisions, and must not draw the differences again.
  const decided = computed(() => draft.value?.settled)
  /** Differences left to decide, by section. */
  const sections = computed(() => {
    const settled = new Set(decided.value)
    return read.value
      .map(({ section, entries }) => ({
        section,
        entries: entries.filter((entry) => !settled.has(entry.id)),
      }))
      .filter(({ entries }) => entries.length > 0)
  })
  const count = computed(() =>
    sections.value.reduce((total, { entries }) => total + entries.length, 0),
  )

  /** Reads the differences of the version as saved, when it has some. */
  async function load(outdated: boolean | undefined): Promise<void> {
    read.value = outdated ? await getVersionDiff(id()) : []
    loaded.value = true
  }

  /** Leaves out the differences whose decision has just been saved. */
  function forget(ids: readonly string[]): void {
    read.value = read.value.map(({ section, entries }) => ({
      section,
      entries: entries.filter(({ id: gap }) => !ids.includes(gap)),
    }))
  }

  /** Draft with some differences taken from the master CV, and the categories that leave the top of the CV. */
  async function take(
    current: VersionDraft,
    ids: string[],
  ): Promise<{ draft: VersionDraft; lost: string[] }> {
    const { content, layout } = current
    const taken = await resyncVersion(id(), { take: ids, content, layout })
    return {
      draft: {
        content: taken.content,
        layout: taken.layout,
        settled: [...current.settled, ...ids],
      },
      lost: taken.removed_featured_categories,
    }
  }

  /** Draft that keeps its own side of some differences. */
  const keep = (current: VersionDraft, ids: string[]): VersionDraft => ({
    ...current,
    settled: [...current.settled, ...ids],
  })

  return { sections, count, loaded, load, forget, take, keep }
}
