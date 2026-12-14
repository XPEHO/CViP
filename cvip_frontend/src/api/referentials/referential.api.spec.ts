import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import { referentialApi } from './referential.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
}))

describe('referential.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('liste tout un référentiel fusionnable, doublons fusionnés compris', async () => {
    await referentialApi('/sectors', { mergeable: true }).list()
    expect(request).toHaveBeenCalledWith('/sectors?include_merged=true')
  })

  it('liste un référentiel sans fusion tel quel, éléments désactivés compris', async () => {
    await referentialApi('/skill-levels', { mergeable: false }).list()
    expect(request).toHaveBeenCalledWith('/skill-levels')
  })

  it('crée un élément', async () => {
    await referentialApi('/sectors', { mergeable: true }).create({ name_fr: 'Énergie' })
    expect(request).toHaveBeenCalledWith('/sectors', {
      method: 'POST',
      body: JSON.stringify({ name_fr: 'Énergie' }),
    })
  })

  it('modifie un élément, son état actif compris', async () => {
    await referentialApi('/sectors', { mergeable: true }).update('x1', { active: false })
    expect(request).toHaveBeenCalledWith('/sectors/x1', {
      method: 'PATCH',
      body: JSON.stringify({ active: false }),
    })
  })

  it('fusionne un doublon dans l’élément cible', async () => {
    await referentialApi('/certifications', { mergeable: true }).merge?.('x1', 'x2')
    expect(request).toHaveBeenCalledWith('/certifications/x1/merge', {
      method: 'POST',
      body: JSON.stringify({ target_id: 'x2' }),
    })
  })

  it('n’offre pas la fusion pour un référentiel sans doublons', () => {
    expect(referentialApi('/skill-levels', { mergeable: false }).merge).toBeUndefined()
  })
})
