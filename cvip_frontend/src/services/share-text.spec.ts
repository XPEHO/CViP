import { describe, expect, it } from 'vitest'
import type { Share, ShareRecipient } from '@/api/shares/shares.api'
import { accessText, openedText, openRecipients, shareText, viewsText } from './share-text'

const NOW = new Date('2027-01-10T12:00:00Z')

/** Recipient with these values. */
const recipient = (values: Partial<ShareRecipient> = {}): ShareRecipient => ({
  id: 'r1',
  name: 'Alice Client',
  email: 'alice@example.org',
  revoked_at: null,
  views: 0,
  downloads: 0,
  last_viewed_at: null,
  ...values,
})

/** Share open until February, with these values. */
const share = (values: Partial<Share> = {}): Share => ({
  id: 's1',
  expires_at: '2027-02-01T12:00:00Z',
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-01T12:00:00Z',
  recipients: [recipient()],
  ...values,
})

describe('shareText', () => {
  it('dit jusqu’à quand l’accès est ouvert, puis quand il s’est terminé', () => {
    expect(shareText(share({ allow_download: true }), NOW)).toBe(
      'Accès ouvert jusqu’au 01/02/2027, PDF autorisé',
    )
    expect(shareText(share({ expires_at: '2027-01-05T12:00:00Z' }), NOW)).toBe(
      'Terminé le 05/01/2027',
    )
    expect(shareText(share({ revoked_at: '2027-01-08T12:00:00Z' }), NOW)).toBe(
      'Terminé le 08/01/2027',
    )
  })
})

describe('viewsText', () => {
  it('résume les consultations et les téléchargements', () => {
    expect(viewsText(recipient())).toBe('Jamais ouvert')
    expect(viewsText(recipient({ views: 1, last_viewed_at: '2027-01-05T12:00:00Z' }))).toBe(
      '1\u00A0consultation, le 05/01/2027',
    )
    expect(
      viewsText(recipient({ views: 3, downloads: 1, last_viewed_at: '2027-01-05T12:00:00Z' })),
    ).toBe('3\u00A0consultations, la dernière le 05/01/2027, 1\u00A0téléchargement')
  })
})

describe('openedText et accessText', () => {
  it('compte les destinataires et ceux qui ont ouvert, tous partages réunis', () => {
    expect(openedText([share()])).toBe('1 destinataire, jamais ouvert')
    expect(
      openedText([share({ recipients: [recipient({ views: 2 })] }), share({ id: 's2' })]),
    ).toBe('2 destinataires, 1 l’a ouvert')
  })

  it('donne la fin la plus lointaine parmi les accès encore ouverts', () => {
    const later = share({ id: 's2', expires_at: '2027-02-10T12:00:00Z' })
    const cut = share({
      id: 's3',
      expires_at: '2027-03-01T12:00:00Z',
      revoked_at: '2027-01-02T12:00:00Z',
    })
    expect(accessText([later, share(), cut], NOW)).toBe('Ouvert jusqu’au 10/02/2027')
    expect(accessText([cut], NOW)).toBe('Accès terminé')
  })

  it('dit l’accès terminé quand chaque destinataire a perdu le sien', () => {
    const emptied = share({ recipients: [recipient({ revoked_at: '2027-01-02T12:00:00Z' })] })
    expect(accessText([emptied], NOW)).toBe('Accès terminé')
  })
})

describe('openRecipients', () => {
  it('ne garde que les liens qui ouvrent encore le CV', () => {
    const shares = [
      share({ recipients: [recipient(), recipient({ id: 'r2', revoked_at: '2027-01-02' })] }),
      share({ id: 's2', revoked_at: '2027-01-02T12:00:00Z' }),
      share({ id: 's3', expires_at: '2027-01-02T12:00:00Z' }),
    ]
    expect(openRecipients(shares, NOW).map(({ id }) => id)).toEqual(['r1'])
  })
})
