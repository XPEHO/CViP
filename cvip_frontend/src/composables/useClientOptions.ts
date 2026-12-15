/** Sectors and business owners a client form offers, each loaded once and only when asked for. */
import { ref } from 'vue'
import { listClientOwners } from '@/api/clients/clients.api'
import type { ClientOwner } from '@/api/clients/clients.api'
import { listActiveSectors } from '@/api/referentials/sectors.api'
import type { Sector } from '@/api/referentials/sectors.api'

/** Lists of the choices of a client form, and the calls that fill them. */
export function useClientOptions() {
  const sectors = ref<Sector[]>([])
  const owners = ref<ClientOwner[]>([])
  let sectorsLoaded = false
  let ownersLoaded = false

  /** Loads the sectors on the first call; a failure lets the next call try again. */
  async function loadSectors(): Promise<void> {
    if (sectorsLoaded) return
    sectors.value = await listActiveSectors()
    sectorsLoaded = true
  }

  /** Loads the business owners on the first call; a failure lets the next call try again. */
  async function loadOwners(): Promise<void> {
    if (ownersLoaded) return
    owners.value = await listClientOwners()
    ownersLoaded = true
  }

  return { sectors, owners, loadSectors, loadOwners }
}
