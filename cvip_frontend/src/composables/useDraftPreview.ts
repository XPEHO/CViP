/** Rendering of a version that follows its changes, asked to the server once the typing pauses. */
import { onBeforeUnmount, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { previewVersion, previewVersionDraft } from '@/api/cv/cv.api'
import type { VersionDraft } from '@/services/version-draft'
import { withBodyOf } from '@/utils/preview-html'

/** Pause after which the changes are rendered, in milliseconds. */
const PAUSE = 400

/** Rendering of the version `id()`: of its draft while it has one, of what is saved after `load`. */
export function useDraftPreview(id: () => string, draft: Ref<VersionDraft | null>) {
  const html = ref<string | null>(null)
  /** Whether the last changes could not be rendered: the one shown is then older. */
  const failed = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Rank of the last call: the answer of an older one is ignored. */
  let last = 0

  /** Shows what `call` renders, unless another call was made meanwhile. */
  async function render(call: () => Promise<string>): Promise<void> {
    clearTimeout(timer)
    last += 1
    const rank = last
    try {
      const page = await call()
      if (rank !== last) return
      html.value = page
      failed.value = false
    } catch {
      if (rank === last) failed.value = true
    }
  }

  watch(draft, (value, previous) => {
    const same = value?.content === previous?.content && value?.layout === previous?.layout
    if (!value || !previous || same) return
    clearTimeout(timer)
    const { content, layout } = value
    timer = setTimeout(
      () =>
        void render(async () => {
          // The rendering of a draft comes without the fonts, which the page of the version brought.
          const page = html.value ?? (await previewVersion(id()))
          return withBodyOf(page, await previewVersionDraft(id(), { content, layout }))
        }),
      PAUSE,
    )
  })
  onBeforeUnmount(() => clearTimeout(timer))

  return { html, failed, load: () => render(() => previewVersion(id())) }
}
