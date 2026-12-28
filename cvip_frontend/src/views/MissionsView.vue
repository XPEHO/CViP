<script setup lang="ts">
/** « Missions »: who is on a mission and until when, who has none, and the missions the consultants added. */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { UserPlus } from '@lucide/vue'
import { listClientNames } from '@/api/clients/clients.api'
import type { ClientName } from '@/api/clients/clients.api'
import {
  createDeclaredMission,
  createMission,
  dismissDeclaredMission,
  getMissionOverview,
} from '@/api/missions/missions.api'
import type {
  DeclaredMission,
  DeclaredMissionValues,
  MissionOverview,
  NewMission,
} from '@/api/missions/missions.api'
import { listAllProjects } from '@/api/projects/projects.api'
import type { ProjectSummary } from '@/api/projects/projects.api'
import DeclaredMissionCard from '@/components/DeclaredMissionCard.vue'
import DeclaredMissionDialog from '@/components/DeclaredMissionDialog.vue'
import MissionDialog from '@/components/MissionDialog.vue'
import MissionLegend from '@/components/MissionLegend.vue'
import MissionTimeline from '@/components/MissionTimeline.vue'
import SegmentedChoice from '@/components/SegmentedChoice.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import {
  availabilityOf,
  clientRows,
  consultantRows,
  timelineCounts,
  timelineMonths,
  weeksAfter,
} from '@/services/mission-timeline'
import { countOf } from '@/services/text'
import { useDeclaredMissionsStore } from '@/stores/declared-missions'
import { useSessionStore } from '@/stores/session'
import { localDate } from '@/utils/date'

/** Ways to group the missions. */
const GROUPINGS = [
  { value: 'consultant', label: 'Par consultant' },
  { value: 'client', label: 'Par client' },
]
/** Weeks before the end of a mission from which it stands out. */
const NOTICES = [4, 6, 8, 12]

const router = useRouter()
const toast = useToast()
const session = useSessionStore()
const declared = useDeclaredMissionsStore()
const { status, pending, refusal, attempt } = useActionStatus()

const overview = shallowRef<MissionOverview | null>(null)
const grouping = ref('consultant')
const weeks = ref(8)
const today = localDate(new Date())
const writes = computed(() => session.can('manageProjects'))

const clients = shallowRef<ClientName[]>([])
const projects = shallowRef<ProjectSummary[]>([])
const assigning = ref(false)
/** Mission of a consultant being created. */
const creating = ref<DeclaredMission | null>(null)

const limit = computed(() => weeksAfter(today, weeks.value))
const head = timelineMonths(today)
const rows = computed(() => {
  if (!overview.value) return []
  const rowsOf = grouping.value === 'client' ? clientRows : consultantRows
  return rowsOf(overview.value, today, limit.value)
})
const subtitle = computed(() => {
  if (!overview.value) return ''
  const { free, ending } = timelineCounts(overview.value, limit.value)
  const missions = countOf(ending, 'mission se termine', 'missions se terminent')
  return `${free} sans mission. ${missions} dans les ${weeks.value} semaines.`
})
const consultants = computed(() => (overview.value ? availabilityOf(overview.value, today) : []))
const openProjects = computed(() => projects.value.filter((project) => project.status !== 'ended'))

/** Reads the missions, and those the consultants added for those who may create them. */
async function load(): Promise<void> {
  const [missions] = await Promise.all([
    getMissionOverview(),
    writes.value ? declared.load() : undefined,
  ])
  overview.value = missions
}

/** Opens the window of a new mission once the projects are read. */
async function assign(): Promise<void> {
  const ready = await attempt(async () => {
    projects.value = await listAllProjects()
  })
  if (ready) assigning.value = true
}

/** Opens the window that creates the mission of a consultant, once the clients and projects are read. */
async function openCreation(mission: DeclaredMission): Promise<void> {
  const ready = await attempt(async () => {
    ;[clients.value, projects.value] = await Promise.all([listClientNames(), listAllProjects()])
  })
  if (ready) creating.value = mission
}

/** Goes to the project a mission was added to. */
async function show(projectId: string, done: string): Promise<void> {
  await router.push({ name: RouteName.Project, params: { id: projectId } })
  toast.show(done)
}

/** Puts a consultant on a project; a refusal keeps the window open with its message. */
async function saveMission(values: NewMission, projectId: string): Promise<void> {
  const saved = await attempt(async () => {
    await createMission(projectId, values)
  })
  if (!saved) return
  assigning.value = false
  await show(projectId, 'Mission enregistrée')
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
async function createFrom(values: DeclaredMissionValues): Promise<void> {
  const id = creating.value?.id
  if (!id) return
  let projectId = ''
  const created = await attempt(async () => {
    projectId = (await createDeclaredMission(id, values)).id
  })
  if (created) {
    creating.value = null
    await show(projectId, 'Mission créée et reliée au CV du consultant')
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

onMounted(() => attempt(load))
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Missions</h1>
        <p class="page-header__subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="writes" class="actions">
        <button type="button" class="btn btn--primary" :disabled="!overview" @click="assign">
          <UserPlus aria-hidden="true" :size="16" />Affecter un consultant
        </button>
      </div>
    </header>
    <output v-if="status && !assigning && !creating" :class="`message message--${status.kind}`">{{
      status.text
    }}</output>

    <section v-if="writes && declared.items.length" class="card" aria-labelledby="declared-title">
      <h2 id="declared-title">À traiter</h2>
      <ul class="to-create">
        <li v-for="mission in declared.items" :key="mission.id">
          <DeclaredMissionCard
            :mission="mission"
            @create="openCreation(mission)"
            @dismiss="ignore(mission)"
          />
        </li>
      </ul>
    </section>

    <template v-if="overview">
      <div class="choices">
        <SegmentedChoice v-model="grouping" legend="Regrouper" hide-legend :options="GROUPINGS" />
        <div class="notice">
          <label for="mission-weeks">Prévenir avant la fin</label>
          <select id="mission-weeks" v-model.number="weeks">
            <option v-for="notice in NOTICES" :key="notice" :value="notice">
              {{ notice }} semaines
            </option>
          </select>
        </div>
      </div>
      <MissionLegend :weeks="weeks" :by-client="grouping === 'client'" />
      <MissionTimeline
        v-if="rows.length"
        :rows="rows"
        :head="head"
        :heading="grouping === 'client' ? 'Client et consultant' : 'Consultant'"
        :opens-projects="writes"
      />
      <p v-else class="card empty">Aucune mission en cours ou à venir.</p>
    </template>

    <template v-if="writes">
      <MissionDialog
        :open="assigning"
        :consultants="consultants"
        :projects="openProjects"
        :default-start="today"
        :pending="pending"
        :error="refusal"
        @save="saveMission"
        @close="assigning = false"
      />
      <DeclaredMissionDialog
        :mission="creating"
        :clients="clients"
        :projects="projects"
        :pending="pending"
        :error="refusal"
        @save="createFrom"
        @close="creating = null"
      />
    </template>
  </section>
</template>

<style scoped lang="scss">
.to-create {
  display: grid;
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.875rem;
}

.notice {
  display: flex;
  align-items: center;
  gap: 0.625rem;

  label {
    color: var(--color-text);
    font-size: 0.875rem;
    font-weight: 700;
  }

  select {
    width: 9.375rem;
  }
}
</style>
