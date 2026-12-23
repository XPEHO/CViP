/** Wording of the shares of a version: how long they last, and what their recipients did. */
import type { NewShare, Share, ShareRecipient } from '@/api/shares/shares.api'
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
  // A number stays on the line of its noun.
  return `${countOf(views, 'consultation', 'consultations')}${last}${pdf}`.replaceAll(
    /(\d) (?=\p{L})/gu,
    '$1\u00A0',
  )
}

/** Recipients whose link still opens. */
export const openRecipients = (shares: readonly Share[], now: Date): ShareRecipient[] =>
  shares
    .filter((share) => shareState(share, now) === 'active')
    .flatMap(({ recipients }) => recipients.filter(({ revoked_at }) => !revoked_at))

/** How many people received a version and how many opened it. */
export function openedText(shares: readonly Share[]): string {
  const recipients = shares.flatMap((share) => share.recipients)
  const opened = recipients.filter(({ views }) => views > 0).length
  const verb = opened > 1 ? 'l’ont' : 'l’a'
  const seen = opened ? `${opened} ${verb} ouvert` : 'jamais ouvert'
  return `${countOf(recipients.length, 'destinataire', 'destinataires')}, ${seen}`
}

/** Until when a version can still be opened by someone, or that nobody can any more. */
export function accessText(shares: readonly Share[], now: Date): string {
  const ends = shares
    .filter((share) => openRecipients([share], now).length > 0)
    .map(({ expires_at }) => expires_at)
  // ISO instants in UTC sort as text.
  ends.sort((a, b) => a.localeCompare(b))
  const last = ends.at(-1)
  return last ? `Ouvert jusqu’au ${formatDay(last)}` : 'Accès terminé'
}

/** Recipients as typed, without the spaces around. */
export const trimmedRecipients = (recipients: NewShare['recipients']): NewShare['recipients'] =>
  recipients.map(({ name, email }) => ({ name: name.trim(), email: email.trim() }))
