import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../core/http-client'
import {
  addClientContact,
  archiveClient,
  createClient,
  getClient,
  listClientOwners,
  listClients,
  removeClientContact,
  restoreClient,
  updateClient,
  updateClientContact,
} from './clients.api'

vi.mock('../core/http-client', () => ({
  request: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
}))

describe('clients.api', () => {
  beforeEach(() => vi.mocked(request).mockClear())

  it('liste les clients sans filtre, ou avec les filtres posés', async () => {
    await listClients()
    expect(request).toHaveBeenLastCalledWith('/clients')
    await listClients({ q: ' Banque & Co ', sector_id: 's1', mine: true, include_archived: false })
    expect(request).toHaveBeenLastCalledWith(
      '/clients?q=+Banque+%26+Co+&sector_id=s1&mine=true&include_archived=false',
    )
    await listClients({ q: '', mine: undefined })
    expect(request).toHaveBeenLastCalledWith('/clients')
    await listClients({ offset: 50 })
    expect(request).toHaveBeenLastCalledWith('/clients?offset=50')
  })

  it('lit un client et les responsables possibles', async () => {
    await getClient('c1')
    expect(request).toHaveBeenLastCalledWith('/clients/c1')
    await listClientOwners()
    expect(request).toHaveBeenLastCalledWith('/clients/owners')
  })

  it('crée et modifie un client', async () => {
    const values = {
      name: 'Client Exemple',
      siret: null,
      sector_id: null,
      address: null,
      postal_code: null,
      city: 'Nantes',
      country: null,
      email_domain: null,
      owner_id: 'u1',
    }
    await createClient(values)
    expect(request).toHaveBeenLastCalledWith('/clients', {
      method: 'POST',
      body: JSON.stringify(values),
    })
    await updateClient('c1', { city: 'Lille' })
    expect(request).toHaveBeenLastCalledWith('/clients/c1', {
      method: 'PATCH',
      body: JSON.stringify({ city: 'Lille' }),
    })
  })

  it('archive et restaure un client', async () => {
    await archiveClient('c1')
    expect(request).toHaveBeenLastCalledWith('/clients/c1/archive', { method: 'POST' })
    await restoreClient('c1')
    expect(request).toHaveBeenLastCalledWith('/clients/c1/restore', { method: 'POST' })
  })

  it('ajoute, modifie et supprime un contact', async () => {
    const values = { name: 'Alex Exemple', job_title: null, email: null, phone: null }
    await addClientContact('c1', values)
    expect(request).toHaveBeenLastCalledWith('/clients/c1/contacts', {
      method: 'POST',
      body: JSON.stringify(values),
    })
    await updateClientContact('c1', 'p1', { phone: null })
    expect(request).toHaveBeenLastCalledWith('/clients/c1/contacts/p1', {
      method: 'PATCH',
      body: JSON.stringify({ phone: null }),
    })
    await removeClientContact('c1', 'p1')
    expect(request).toHaveBeenLastCalledWith('/clients/c1/contacts/p1', { method: 'DELETE' })
  })
})
