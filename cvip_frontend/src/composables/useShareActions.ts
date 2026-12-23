/** Actions on the shares of a page (extend, add recipients, cut an access) and the window open for one of them. */
import { reactive, ref } from 'vue'
import {
  addShareRecipients,
  revokeRecipient,
  revokeShare,
  updateShareExpiry,
} from '@/api/shares/shares.api'
import type { IssuedLink, NewShare, Share, ShareRecipient } from '@/api/shares/shares.api'
import { formatDay } from '@/utils/date'
import { useActionStatus } from './useActionStatus'
import { useToast } from './useToast'

/** Share an action is about, with what names it in the windows. */
export interface ShareTarget {
  share: Share
  /** Name of the version. */
  version: string
  /** Client of the version, `null` for none. */
  client: string | null
}

/** Window open over the page. */
type ShareWindow =
  | { name: 'extend' | 'add' | 'revoke-share'; target: ShareTarget }
  | { name: 'revoke-recipient'; target: ShareTarget; recipient: ShareRecipient }
  | { name: 'links' }

/** Window open and actions of `ShareDialogs`; `reload` reads the shares of the page again and shows its own errors. */
export function useShareActions(reload: () => Promise<unknown>) {
  const toast = useToast()
  const { status, pending, attempt } = useActionStatus()
  const dialog = ref<ShareWindow | null>(null)
  /** Links to pass on: their passwords are shown nowhere else, so they stay until the user says it is done. */
  const issued = ref<IssuedLink[]>([])

  /** Opens a window, without the error of the previous one. */
  function open(next: ShareWindow): void {
    status.value = null
    dialog.value = next
  }

  /** Closes the window; after an error, a colleague may have changed the share: the shares are read again. */
  function close(): void {
    const failed = status.value !== null
    status.value = null
    dialog.value = null
    if (failed) void reload()
  }

  /** Shows links just created, with those not passed on yet. */
  function give(links: IssuedLink[]): void {
    issued.value = [...issued.value, ...links]
    open({ name: 'links' })
  }

  /** Forgets the links once they were passed on. */
  function forget(): void {
    issued.value = []
    close()
  }

  /** Runs the action of the window, closes it, says it is done and reads the shares again; an error stays in the window. */
  async function run(call: () => Promise<unknown>, done: string, undo?: () => unknown) {
    const ok = await attempt(async () => {
      await call()
    })
    if (!ok) return
    close()
    toast.show(done, undo)
    await reload()
  }

  /** Puts back the end a share had. */
  async function restore(share: Share): Promise<void> {
    const ok = await attempt(async () => {
      await updateShareExpiry(share.id, share.expires_at)
    })
    if (!ok) toast.show(status.value?.text ?? '')
    await reload()
  }

  /** Moves the end of the share. */
  const extend = ({ share }: ShareTarget, end: Date): Promise<void> =>
    run(
      () => updateShareExpiry(share.id, end.toISOString()),
      `Accès ouvert jusqu’au ${formatDay(end.toISOString())}`,
      () => restore(share),
    )

  /** Adds recipients to the share and shows their links. */
  async function add({ share }: ShareTarget, recipients: NewShare['recipients']): Promise<void> {
    const ok = await attempt(async () => {
      give((await addShareRecipients(share.id, recipients)).recipients)
    })
    if (ok) await reload()
  }

  /** Cuts the access of one recipient. */
  const cutRecipient = ({ id }: ShareRecipient): Promise<void> =>
    run(() => revokeRecipient(id), 'Accès retiré')

  /** Cuts every access of the share. */
  const cutShare = ({ share }: ShareTarget): Promise<void> =>
    run(() => revokeShare(share.id), 'Tous les accès sont retirés')

  return reactive({
    dialog,
    issued,
    status,
    pending,
    open,
    close,
    give,
    forget,
    extend,
    add,
    cutRecipient,
    cutShare,
  })
}

/** What `useShareActions` gives. */
export type ShareActions = ReturnType<typeof useShareActions>
