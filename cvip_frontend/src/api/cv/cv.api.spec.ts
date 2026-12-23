import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request, requestBlob, requestText } from '../core/http-client'
import * as api from './cv.api'

vi.mock('../core/http-client', () => ({
  BASE_URL: '/api',
  request: vi.fn<() => Promise<undefined>>().mockResolvedValue(undefined),
  requestText: vi.fn<() => Promise<string>>().mockResolvedValue('<p>cv</p>'),
  requestBlob: vi.fn<() => Promise<Blob>>().mockResolvedValue(new Blob()),
}))

describe('cv.api', () => {
  beforeEach(() => {
    vi.mocked(request).mockClear()
    vi.mocked(requestText).mockClear()
    vi.mocked(requestBlob).mockClear()
  })

  const calls: [string, () => Promise<unknown>, string, RequestInit?][] = [
    ['listConsultants', () => api.listConsultants(), '/consultants'],
    ['listConsultants filtré', () => api.listConsultants('vue js'), '/consultants?q=vue%20js'],
    ['getMasterCv', () => api.getMasterCv('c1'), '/consultants/c1/cv'],
    ['listVersions', () => api.listVersions('c1'), '/consultants/c1/versions'],
    [
      'createVersion',
      () => api.createVersion('c1', { name: 'AO', client_id: 'k1' }),
      '/consultants/c1/versions',
      { method: 'POST', body: JSON.stringify({ name: 'AO', client_id: 'k1' }) },
    ],
    ['getVersion', () => api.getVersion('v1'), '/versions/v1'],
    [
      'updateVersion',
      () => api.updateVersion('v1', { name: 'Autre' }),
      '/versions/v1',
      { method: 'PATCH', body: JSON.stringify({ name: 'Autre' }) },
    ],
    [
      'duplicateVersion',
      () => api.duplicateVersion('v1'),
      '/versions/v1/duplicate',
      { method: 'POST', body: '{}' },
    ],
    ['deleteVersion', () => api.deleteVersion('v1'), '/versions/v1', { method: 'DELETE' }],
    [
      'resyncVersion',
      () => api.resyncVersion('v1', { take: ['a1'] }),
      '/versions/v1/resync',
      { method: 'POST', body: JSON.stringify({ take: ['a1'] }) },
    ],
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
  ]

  it.each(calls)('%s appelle la bonne route', async (_name, call, path, init) => {
    await call()

    expect(request).toHaveBeenCalledWith(...(init ? [path, init] : [path]))
  })

  it('enregistre le CV maître en remplaçant tout le contenu', async () => {
    const content = { first_name: 'Camille' } as api.CvContent

    await api.saveMasterCv('c1', content)

    expect(request).toHaveBeenCalledWith('/consultants/c1/cv', {
      method: 'PUT',
      body: JSON.stringify({ content }),
    })
  })

  it('récupère les rendus HTML et le PDF', async () => {
    expect(await api.previewMasterCv('c1')).toBe('<p>cv</p>')
    await api.previewVersion('v1')
    await api.versionPdf('v1')

    expect(requestText).toHaveBeenCalledWith('/consultants/c1/cv/preview')
    expect(requestText).toHaveBeenCalledWith('/versions/v1/preview')
    expect(requestBlob).toHaveBeenCalledWith('/versions/v1/pdf')
  })

  it('demande le rendu d’une version avec ses modifications non enregistrées', async () => {
    const draft = { content: { first_name: 'Camille' }, layout: { order: [] } } as unknown as Pick<
      api.CvVersion,
      'content' | 'layout'
    >

    await api.previewVersionDraft('v1', draft)

    expect(requestText).toHaveBeenCalledWith('/versions/v1/preview', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  })

  it('demande le rendu d’un contenu de CV maître non enregistré', async () => {
    const content = { first_name: 'Camille' } as api.CvContent

    expect(await api.previewMasterCvDraft('c1', content)).toBe('<p>cv</p>')

    expect(requestText).toHaveBeenCalledWith('/consultants/c1/cv/preview', {
      method: 'POST',
      body: JSON.stringify({ content }),
    })
  })

  it('déclare le CV maître encore à jour', async () => {
    await api.confirmMasterCv('c1', '2027-01-05T10:00:00.000Z')

    expect(request).toHaveBeenCalledWith('/consultants/c1/cv/confirm', {
      method: 'POST',
      body: JSON.stringify({ updated_at: '2027-01-05T10:00:00.000Z' }),
    })
  })

  it('compose l’adresse publique d’un lien sur l’origine de la page', () => {
    expect(api.publicLinkUrl('/p/abc')).toBe(`${globalThis.location.origin}/api/p/abc`)
  })

  it('donne un libellé à chaque statut et niveau', () => {
    expect(Object.keys(api.STATUS_LABELS)).toEqual(['draft', 'ready', 'sent', 'archived'])
    expect(Object.keys(api.EXPERIENCE_KIND_LABELS)).toEqual(['mission', 'previous'])
    expect(api.CEFR_LEVELS).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  })
})
