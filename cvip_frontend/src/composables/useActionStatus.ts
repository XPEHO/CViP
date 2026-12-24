/** Status message of the actions of a screen (error or success), and the wrapper that fills it. */
import { computed, ref } from 'vue'
import { ApiError } from '@/api/core/api-error'
import type { ApiErrorCode } from '@/api/core/api-error'
import { errorMessage } from '@/utils/errors/error-message'

/** Message shown after an action; an API failure keeps its code (to flag the fields it concerns). */
export interface ActionStatus {
  kind: 'error' | 'success'
  text: string
  code?: ApiErrorCode
}

/** Status of the actions of a screen: `attempt` runs one, shows its error or its success message. */
export function useActionStatus() {
  const status = ref<ActionStatus | null>(null)
  const pending = ref(false)
  /** Text of the error, for the window that stays open on a refusal. */
  const refusal = computed(() => (status.value?.kind === 'error' ? status.value.text : null))

  /** Runs an action; returns whether it succeeded. */
  async function attempt(action: () => Promise<void>, success?: string): Promise<boolean> {
    status.value = null
    pending.value = true
    try {
      await action()
      if (success) status.value = { kind: 'success', text: success }
      return true
    } catch (err) {
      status.value = {
        kind: 'error',
        text: errorMessage(err),
        ...(err instanceof ApiError ? { code: err.code } : {}),
      }
      return false
    } finally {
      pending.value = false
    }
  }

  /** Shows an error found before any call (form checked on the client). */
  function fail(text: string): void {
    status.value = { kind: 'error', text }
  }

  return { status, pending, refusal, attempt, fail }
}
