/** Creation of a version for a consultant: the window, its choices, and the new version opened in the editor. */
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { listAllClients } from '@/api/clients/clients.api'
import { createVersion, duplicateVersion, listConsultants, listVersions } from '@/api/cv/cv.api'
import type { CvVersion, VersionSummary } from '@/api/cv/cv.api'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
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
  /** Consultants to choose from, when the window opens without one. */
  const consultants = ref<{ id: string; name: string }[]>([])
  const choosing = ref(false)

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

  /** Opens the window where the consultant is still to choose. */
  async function startAny(): Promise<void> {
    const loaded = await attempt(async () => {
      const [list, all] = await Promise.all([listConsultants(), listAllClients()])
      consultants.value = list.map((person) => ({ id: person.id, name: fullName(person) }))
      clients.value = all
    })
    if (!loaded) return
    versions.value = []
    choosing.value = true
  }

  /** Takes the consultant chosen in the window, and reads the versions it can start from. */
  async function choose(id: string): Promise<void> {
    consultant.value = consultants.value.find((person) => person.id === id) ?? null
    versions.value = []
    if (!consultant.value) return
    await attempt(async () => {
      const list = await listVersions(id)
      if (consultant.value?.id === id) versions.value = list
    })
  }

  /** Closes the window. */
  function close(): void {
    status.value = null
    consultant.value = null
    choosing.value = false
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

  return reactive({
    consultant,
    consultants,
    choosing,
    clients,
    versions,
    status,
    pending,
    start,
    startAny,
    choose,
    close,
    create,
  })
}

/** What `useVersionCreation` gives. */
export type VersionCreation = ReturnType<typeof useVersionCreation>
