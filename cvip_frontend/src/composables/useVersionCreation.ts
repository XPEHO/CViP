/** Creation of a version for a consultant: the window, its choices, and the new version opened in the editor. */
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { listAllClients } from '@/api/clients/clients.api'
import { createVersion, duplicateVersion, listVersions } from '@/api/cv/cv.api'
import type { CvVersion, VersionSummary } from '@/api/cv/cv.api'
import { RouteName } from '@/router/route-name'
import { useActionStatus } from './useActionStatus'
import { useToast } from './useToast'

/** Values of a new version. */
export interface NewVersion {
  name: string
  client_id: string | null
  /** Version it starts from, `null` for the master CV. */
  from: string | null
}

/** Window of `VersionCreateDialog` and its actions; `status` also says why it could not open. */
export function useVersionCreation() {
  const router = useRouter()
  const toast = useToast()
  const { status, pending, attempt } = useActionStatus()
  /** Consultant the version is for, `null` while the window is closed. */
  const consultant = ref<{ id: string; name: string } | null>(null)
  const clients = ref<{ id: string; name: string }[]>([])
  const versions = ref<VersionSummary[]>([])

  /** Opens the window for a consultant, its choices loaded. */
  async function start(person: { id: string; name: string }): Promise<void> {
    const loaded = await attempt(async () => {
      ;[clients.value, versions.value] = await Promise.all([
        listAllClients(),
        listVersions(person.id),
      ])
    })
    if (loaded) consultant.value = person
  }

  /** Closes the window. */
  function close(): void {
    status.value = null
    consultant.value = null
  }

  /** Creates the version and opens it. */
  async function create({ from, ...values }: NewVersion): Promise<void> {
    const person = consultant.value
    if (!person) return
    let created = null as CvVersion | null
    await attempt(async () => {
      created = await (from ? duplicateVersion(from, values) : createVersion(person.id, values))
    })
    if (!created) return
    close()
    await router.push({ name: RouteName.Version, params: { id: created.id } })
    toast.show('Version créée')
  }

  return reactive({ consultant, clients, versions, status, pending, start, close, create })
}

/** What `useVersionCreation` gives. */
export type VersionCreation = ReturnType<typeof useVersionCreation>
