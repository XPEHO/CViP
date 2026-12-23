/** Wording of the shares of a version: how long they last, and what their recipients did. */
import type { Share, ShareRecipient } from '@/api/cv/cv.api'
import { formatDay } from '@/utils/date'
import { shareState } from './share-state'
import { countOf } from './text'

/** Until when a share is open, or when it ended, and whether it gives the PDF. */
export function shareText(share: Share, now: Date): string {
  const ended = share.revoked_at ?? share.expires_at
  const text =
    shareState(share, now) === 'active'
      ? `Accès ouvert jusqu’au ${formatDay(share.expires_at)}`
      : `Terminé le ${formatDay(ended)}`
  return share.allow_download ? `${text}, PDF autorisé` : text
}

/** Views and downloads of a recipient. */
export function viewsText({ views, downloads, last_viewed_at }: ShareRecipient): string {
  if (views === 0) return 'Jamais ouvert'
  const latest = views > 1 ? 'la dernière le' : 'le'
  const last = last_viewed_at ? `, ${latest} ${formatDay(last_viewed_at)}` : ''
  const pdf = downloads > 0 ? `, ${countOf(downloads, 'téléchargement', 'téléchargements')}` : ''
  return `${countOf(views, 'consultation', 'consultations')}${last}${pdf}`
}

/** Recipients whose link still opens. */
export const openRecipients = (shares: readonly Share[], now: Date): ShareRecipient[] =>
  shares
    .filter((share) => shareState(share, now) === 'active')
    .flatMap(({ recipients }) => recipients.filter(({ revoked_at }) => !revoked_at))
