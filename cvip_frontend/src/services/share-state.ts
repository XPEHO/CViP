/** Pure helper giving the state of a share (active, expired or revoked). */

/** State of a share; a revocation wins over an expiry. */
export type ShareState = 'active' | 'expired' | 'revoked'

/** French labels of the share states. */
export const SHARE_STATE_LABELS: Record<ShareState, string> = {
  active: 'Actif',
  expired: 'Expiré',
  revoked: 'Accès retiré',
}

/** State of the share at the given time. */
export function shareState(
  share: { revoked_at: string | null; expires_at: string },
  now: Date,
): ShareState {
  if (share.revoked_at) return 'revoked'
  return new Date(share.expires_at) < now ? 'expired' : 'active'
}
