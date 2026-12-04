/** Master CV of the signed-in consultant for the screens that edit one part of it. */
import { onMounted, ref } from 'vue'
import { getMasterCv, saveMasterCv } from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import { useActionStatus } from '@/composables/useActionStatus'
import { useSessionStore } from '@/stores/session'

/** Master CV loaded on mount, `save` sending it whole with a success message; `status` and `pending` follow both. */
export function useMasterCv() {
  const consultantId = useSessionStore().user?.consultant_id ?? ''
  const { status, pending, attempt } = useActionStatus()
  const content = ref<CvContent | null>(null)

  /** Saves the whole master CV with the change; returns whether it succeeded. */
  function save(next: CvContent, done: string): Promise<boolean> {
    return attempt(async () => {
      content.value = (await saveMasterCv(consultantId, next)).content
    }, done)
  }

  onMounted(() =>
    attempt(async () => {
      content.value = (await getMasterCv(consultantId)).content
    }),
  )

  return { content, status, pending, save }
}
