/** Deciding about a mission a consultant added: creating it or leaving it on the CV. */
import { reactive, ref, shallowRef } from 'vue'
import { listClientNames } from '@/api/clients/clients.api'
import type { ClientName } from '@/api/clients/clients.api'
import { createDeclaredMission, dismissDeclaredMission } from '@/api/missions/missions.api'
import type { DeclaredMission, DeclaredMissionValues } from '@/api/missions/missions.api'
import { listAllProjects } from '@/api/projects/projects.api'
import type { ProjectSummary } from '@/api/projects/projects.api'
import { useDeclaredMissionsStore } from '@/stores/declared-missions'
import type { useActionStatus } from './useActionStatus'
import { useToast } from './useToast'

/** What the screen brings: its status, and what follows a mission created. */
export interface DeclaredAnswerHost {
  actions: ReturnType<typeof useActionStatus>
  created: () => unknown
}

/** Window of `DeclaredMissionDialog` and the two answers. */
export function useDeclaredAnswers({ actions, created }: DeclaredAnswerHost) {
  const toast = useToast()
  const declared = useDeclaredMissionsStore()
  const { status, attempt } = actions

  const clients = shallowRef<ClientName[]>([])
  const projects = shallowRef<ProjectSummary[]>([])
  /** Mission of a consultant being created. */
  const creating = ref<DeclaredMission | null>(null)

  /** Opens the window that creates the mission of a consultant, once the clients and projects are read. */
  async function open(mission: DeclaredMission): Promise<void> {
    const ready = await attempt(async () => {
      ;[clients.value, projects.value] = await Promise.all([listClientNames(), listAllProjects()])
    })
    if (ready) creating.value = mission
  }

  /** Closes the window. */
  function close(): void {
    status.value = null
    creating.value = null
  }

  /** Reads the missions to create again, once someone else decided about one of them. */
  async function refresh(): Promise<void> {
    creating.value = null
    try {
      await declared.load()
    } catch {
      // The list stays as it was, under the message of the refusal.
    }
  }

  /** Creates the mission of a consultant; a refusal keeps the window open with its message. */
  async function create(values: DeclaredMissionValues): Promise<void> {
    const id = creating.value?.id
    if (!id) return
    const done = await attempt(async () => {
      await createDeclaredMission(id, values)
    })
    if (done) {
      creating.value = null
      await created()
    } else if (status.value?.code === 'MISSION_NOT_FOUND') await refresh()
  }

  /** Leaves a mission on the CV of its consultant only, or offers it again. */
  async function dismiss({ id }: DeclaredMission, dismissed: boolean): Promise<boolean> {
    const done = await attempt(async () => {
      await dismissDeclaredMission(id, dismissed)
      await declared.load()
    })
    if (!done && status.value?.code === 'MISSION_NOT_FOUND') await refresh()
    return done
  }

  /** Dismisses a mission, with a way back. */
  async function ignore(mission: DeclaredMission): Promise<void> {
    if (await dismiss(mission, true))
      toast.show('Ignorée : elle reste sur le CV, sans mission dans CViP', () =>
        dismiss(mission, false),
      )
  }

  return reactive({ clients, projects, creating, open, close, create, ignore })
}
