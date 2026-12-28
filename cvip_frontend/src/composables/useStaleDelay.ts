/** Delay after which a CV is to update, as set by the administrator. */
import { onMounted, ref } from 'vue'
import type { Ref } from 'vue'
import { getSettings } from '@/api/settings/settings.api'
import { DEFAULT_STALE_DAYS } from '@/services/cv-freshness'

/** Days read from the settings; the delay of a new installation until they answer, or if they do not. */
export function useStaleDelay(): Ref<number> {
  const days = ref(DEFAULT_STALE_DAYS)
  onMounted(async () => {
    try {
      days.value = (await getSettings()).stale_after_days
    } catch {
      // The page stays usable: only the « À mettre à jour » flag depends on this value.
    }
  })
  return days
}
