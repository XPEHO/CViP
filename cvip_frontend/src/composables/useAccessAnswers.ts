/** Answering an access request: the window open, the call and what follows it, for « Partages » and the home page. */
import { computed, reactive, ref } from 'vue'
import { acceptAccessRequest, refuseAccessRequest } from '@/api/shares/shares.api'
import type { AccessRequest, IssuedShare } from '@/api/shares/shares.api'
import type { useActionStatus } from './useActionStatus'
import { useToast } from './useToast'

/** What the screen brings: its status, where to show the link, and how to read its lists again. */
export interface AccessAnswerHost {
  actions: ReturnType<typeof useActionStatus>
  give: (links: IssuedShare['recipients']) => void
  /** `withShares`: an access was given, so the shares changed too; it shows its own errors. */
  reload: (withShares: boolean) => Promise<unknown>
}

/** Windows of `AccessAnswerDialogs` and their actions. */
export function useAccessAnswers({ actions, give, reload }: AccessAnswerHost) {
  const toast = useToast()
  const { status, pending, attempt } = actions

  /** Request being answered, and how. */
  const answering = ref<{ answer: 'accept' | 'refuse'; request: AccessRequest } | null>(null)
  const accepted = computed(() =>
    answering.value?.answer === 'accept' ? answering.value.request : null,
  )
  const refused = computed(() =>
    answering.value?.answer === 'refuse' ? answering.value.request : null,
  )
  const error = computed(() => (status.value?.kind === 'error' ? status.value.text : null))

  /** Opens the window of an answer, or closes it. */
  function open(next: typeof answering.value): void {
    status.value = null
    answering.value = next
  }

  /** Closes the window of an answer; after a refusal by the server, a colleague may have answered first: the lists are read again. */
  async function close(): Promise<void> {
    const refusedByServer = status.value?.kind === 'error'
    open(null)
    if (refusedByServer) await reload(true)
  }

  /** Gives the access asked for and shows its link. */
  async function accept(days: number | null): Promise<void> {
    const request = accepted.value
    if (!request) return
    const done = await attempt(async () => {
      const { recipients } = await acceptAccessRequest(request.id, days)
      open(null)
      give(recipients)
    })
    if (done) await reload(true)
  }

  /** Refuses the request. */
  async function refuse(): Promise<void> {
    const request = refused.value
    if (!request) return
    const done = await attempt(() => refuseAccessRequest(request.id))
    if (!done) return
    open(null)
    toast.show('Demande refusée')
    await reload(false)
  }

  return reactive({ answering, accepted, refused, pending, error, open, close, accept, refuse })
}

/** What `useAccessAnswers` gives. */
export type AccessAnswers = ReturnType<typeof useAccessAnswers>
