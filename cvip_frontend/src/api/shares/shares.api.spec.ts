import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import * as api from './shares.api'

vi.mock('../core/http-client', () => ({
  BASE_URL: '/api',
  request: vi.fn<() => Promise<unknown>>(),
}))

describe('shares.api', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  const calls: [string, () => Promise<unknown>, string, RequestInit?][] = [
    ['listShares', () => api.listShares('v1'), '/versions/v1/shares'],
    [
      'createShare',
      () =>
        api.createShare('v1', {
          recipients: [{ name: 'Alex', email: 'alex@example.org' }],
          expires_in_days: 30,
          allow_download: false,
        }),
      '/versions/v1/shares',
      {
        method: 'POST',
        body: JSON.stringify({
          recipients: [{ name: 'Alex', email: 'alex@example.org' }],
          expires_in_days: 30,
          allow_download: false,
        }),
      },
    ],
    ['revokeShare', () => api.revokeShare('s1'), '/shares/s1/revoke', { method: 'POST' }],
    [
      'revokeRecipient',
      () => api.revokeRecipient('r1'),
      '/share-recipients/r1/revoke',
      { method: 'POST' },
    ],
    ['searchShares', () => api.searchShares(), '/shares'],
    [
      'searchShares filtré',
      () => api.searchShares({ q: 'banque & co', include_ended: true, offset: 50 }),
      '/shares?q=banque+%26+co&include_ended=true&offset=50',
    ],
    [
      'updateShareExpiry',
      () => api.updateShareExpiry('s1', '2027-02-01T00:00:00Z'),
      '/shares/s1',
      { method: 'PATCH', body: JSON.stringify({ expires_at: '2027-02-01T00:00:00Z' }) },
    ],
    [
      'addShareRecipients',
      () => api.addShareRecipients('s1', [{ name: 'Lou', email: 'lou@example.org' }]),
      '/shares/s1/recipients',
      {
        method: 'POST',
        body: JSON.stringify({ recipients: [{ name: 'Lou', email: 'lou@example.org' }] }),
      },
    ],
    ['listAccessRequests', () => api.listAccessRequests(), '/access-requests'],
    [
      'acceptAccessRequest, même date',
      () => api.acceptAccessRequest('q1', null),
      '/access-requests/q1/accept',
      { method: 'POST', body: '{}' },
    ],
    [
      'acceptAccessRequest, 7 jours',
      () => api.acceptAccessRequest('q1', 7),
      '/access-requests/q1/accept',
      { method: 'POST', body: JSON.stringify({ expires_in_days: 7 }) },
    ],
    [
      'refuseAccessRequest',
      () => api.refuseAccessRequest('q1'),
      '/access-requests/q1/refuse',
      { method: 'POST' },
    ],
  ]

  it.each(calls)('%s appelle la bonne route', async (_name, call, path, init) => {
    await call()
    expect(request).toHaveBeenCalledWith(...(init ? [path, init] : [path]))
  })

  it('lit tous les partages page après page', async () => {
    vi.mocked(request)
      .mockResolvedValueOnce({ items: [{ id: 's1' }], total: 2 })
      .mockResolvedValueOnce({ items: [{ id: 's2' }], total: 2 })
    const all = await api.listAllShares({ consultant_id: 'c1', include_ended: true })
    expect(all.map(({ id }) => id)).toEqual(['s1', 's2'])
    expect(request).toHaveBeenLastCalledWith(
      '/shares?consultant_id=c1&include_ended=true&limit=200&offset=1',
    )
  })
})
