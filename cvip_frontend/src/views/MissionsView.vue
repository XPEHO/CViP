<script setup lang="ts">
/** « Missions »: who is on a mission and until when, and who has none. */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { UserPlus } from '@lucide/vue'
import { createMission, getMissionOverview } from '@/api/missions/missions.api'
import type { MissionOverview, NewMission } from '@/api/missions/missions.api'
import { listAllProjects } from '@/api/projects/projects.api'
import type { ProjectSummary } from '@/api/projects/projects.api'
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
  ENDING_WEEKS,
} from '@/services/mission-timeline'
import { countOf } from '@/services/text'
import { useSessionStore } from '@/stores/session'
import { localDate } from '@/utils/date'
import { useAsked } from '@/composables/useAsked'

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
const actions = useActionStatus()
const { status, pending, refusal, attempt } = actions

const overview = shallowRef<MissionOverview | null>(null)
const grouping = ref('consultant')
const weeks = ref(ENDING_WEEKS)
const today = localDate(new Date())
const writes = computed(() => session.can('manageProjects'))

const projects = shallowRef<ProjectSummary[]>([])
const assigning = ref(false)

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

/** Reads the missions. */
async function load(): Promise<void> {
  overview.value = await getMissionOverview()
}

/** Opens the window of a new mission once the projects are read. */
async function assign(): Promise<void> {
  const ready = await attempt(async () => {
    projects.value = await listAllProjects()
  })
  if (ready) assigning.value = true
}

/** Puts a consultant on a project, then goes to it; a refusal keeps the window open with its message. */
async function saveMission(values: NewMission, projectId: string): Promise<void> {
  const saved = await attempt(async () => {
    await createMission(projectId, values)
  })
  if (!saved) return
  assigning.value = false
  await router.push({ name: RouteName.Project, params: { id: projectId } })
  toast.show('Mission enregistrée')
}

onMounted(() => attempt(load))
useAsked(
  (what) => what === 'affecter' && writes.value && assign(),
  () => overview.value !== null,
)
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
    <output v-if="status && !assigning" :class="`message message--${status.kind}`">{{
      status.text
    }}</output>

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

    <MissionDialog
      v-if="writes"
      :open="assigning"
      :consultants="consultants"
      :projects="openProjects"
      :default-start="today"
      :pending="pending"
      :error="refusal"
      @save="saveMission"
      @close="assigning = false"
    />
  </section>
</template>

<style scoped lang="scss">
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
