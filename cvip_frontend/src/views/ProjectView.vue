<script setup lang="ts">
/** Sheet of a project: the missions of the consultants on it, then its objective and technologies. */
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { Pencil, Trash2, Undo2, UserPlus, CircleMinus } from '@lucide/vue'
import { listConsultants } from '@/api/cv/cv.api'
import { createMission, deleteMission, updateMission } from '@/api/missions/missions.api'
import type { Mission, NewMission } from '@/api/missions/missions.api'
import { deleteProject, getProject, updateProject } from '@/api/projects/projects.api'
import type { NewProject, Project } from '@/api/projects/projects.api'
import { suggestSkillNames } from '@/api/referentials/skills.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import MarkdownText from '@/components/MarkdownText.vue'
import MissionDialog from '@/components/MissionDialog.vue'
import MissionEndDialog from '@/components/MissionEndDialog.vue'
import MissionTable from '@/components/MissionTable.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import ProjectDialog from '@/components/ProjectDialog.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { rangeText } from '@/services/period'

const props = defineProps<{ id: string }>()

const router = useRouter()
const toast = useToast()
const { status, pending, refusal, attempt } = useActionStatus()
const project = ref<Project | null>(null)
const editing = ref(false)
/** Mission window: open on a new mission (`mission` absent) or on an existing one. */
const missionForm = ref<{ mission?: Mission } | null>(null)
const ending = ref<Mission | null>(null)
const removingMission = ref<Mission | null>(null)
const removingProject = ref(false)
const consultants = ref<{ id: string; name: string }[]>([])

const windowOpen = computed(
  () => editing.value || missionForm.value !== null || ending.value !== null,
)

/** Closes every window without saving. */
function closeWindows(): void {
  editing.value = false
  missionForm.value = null
  ending.value = null
  removingMission.value = null
  removingProject.value = false
}

/** Loads the sheet. */
async function load(): Promise<void> {
  closeWindows()
  await attempt(async () => {
    project.value = await getProject(props.id)
  })
}

/** Brings the sheet up to date after a refusal that shows it is out of date; the refusal stays on screen. */
async function resync(): Promise<void> {
  const code = status.value?.code
  if (code === 'PROJECT_NOT_FOUND') {
    closeWindows()
    project.value = null
  } else if (code === 'MISSION_NOT_FOUND' || code === 'PROJECT_NOT_EMPTY') {
    try {
      project.value = await getProject(props.id)
      closeWindows()
    } catch {
      // The sheet stays as it was.
    }
  }
}

/** Saves the project; a refusal keeps the window open with its message. */
async function save({ name, description, start_on, end_on, skills }: NewProject): Promise<void> {
  const saved = await attempt(async () => {
    project.value = await updateProject(props.id, { name, description, start_on, end_on, skills })
  })
  if (!saved) return resync()
  editing.value = false
  toast.show('Projet enregistré')
}

/** Deletes the project the user confirmed, then goes back to the list. */
async function removeProject(): Promise<void> {
  removingProject.value = false
  const name = project.value?.name
  const done = await attempt(async () => {
    await deleteProject(props.id)
    await router.push({ name: RouteName.Projects })
  })
  if (!done) return resync()
  toast.show(`${name} supprimé`)
}

/** Opens the window of a new mission once the consultants are loaded. */
async function openMissionForm(): Promise<void> {
  const ready = await attempt(async () => {
    if (consultants.value.length > 0) return
    consultants.value = (await listConsultants()).map((consultant) => ({
      id: consultant.id,
      name: `${consultant.first_name} ${consultant.last_name}`,
    }))
  })
  if (ready) missionForm.value = {}
}

/** Opens the window of the project, free of the refusal of an earlier one. */
function startEditing(): void {
  status.value = null
  editing.value = true
}

/** Opens a window on a mission, free of the refusal of an earlier one. */
function open(target: 'edit' | 'end', mission: Mission): void {
  status.value = null
  if (target === 'edit') missionForm.value = { mission }
  else ending.value = mission
}

/** Adds or changes the mission of the open window; a refusal keeps it open with its message. */
async function saveMission({ consultant_id, ...values }: NewMission): Promise<void> {
  const mission = missionForm.value?.mission
  const saved = await attempt(async () => {
    project.value = mission
      ? await updateMission(mission.id, values)
      : await createMission(props.id, { consultant_id, ...values })
  })
  if (!saved) return resync()
  missionForm.value = null
  toast.show('Mission enregistrée')
}

/** Gives the mission its actual end. */
async function endMission(endOn: string): Promise<void> {
  const mission = ending.value
  if (!mission) return
  const saved = await attempt(async () => {
    project.value = await updateMission(mission.id, { actual_end_on: endOn })
  })
  if (!saved) return resync()
  ending.value = null
  toast.show('Mission terminée')
}

/** Takes off the project the consultant the user confirmed. */
async function removeMission(): Promise<void> {
  const mission = removingMission.value
  removingMission.value = null
  if (!mission) return
  const done = await attempt(async () => {
    project.value = await deleteMission(mission.id)
  })
  if (!done) return resync()
  toast.show('Mission retirée du projet')
}

watch(() => props.id, load, { immediate: true })
</script>

<template>
  <section class="page">
    <output v-if="status && !windowOpen" :class="`message message--${status.kind}`">{{
      status.text
    }}</output>

    <template v-if="project">
      <header class="page-header">
        <div>
          <nav class="page-header__eyebrow crumbs" aria-label="Fil d’Ariane">
            <RouterLink :to="{ name: RouteName.Clients }">Clients et projets</RouterLink>
            <span aria-hidden="true">/</span>
            <RouterLink :to="{ name: RouteName.Client, params: { id: project.client_id } }">
              {{ project.client_name }}
            </RouterLink>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{{ project.name }}</span>
          </nav>
          <h1>{{ project.name }}</h1>
          <p class="page-header__subtitle">
            <RouterLink
              class="client"
              :to="{ name: RouteName.Client, params: { id: project.client_id } }"
              >{{ project.client_name }}</RouterLink>.
            {{ rangeText(project.start_on, project.end_on) }}
            <PeriodBadge :status="project.status" />
          </p>
        </div>
        <div class="actions">
          <button
            v-if="project.missions.length === 0"
            class="btn btn--danger"
            type="button"
            @click="removingProject = true"
          >
            <Trash2 aria-hidden="true" :size="16" />Supprimer
          </button>
          <button class="btn" type="button" @click="startEditing">
            <Pencil aria-hidden="true" :size="16" />Modifier
          </button>
          <button class="btn btn--primary" type="button" @click="openMissionForm">
            <UserPlus aria-hidden="true" :size="16" />Affecter un consultant
          </button>
        </div>
      </header>

      <MissionTable
        v-if="project.missions.length"
        class="missions"
        :missions="project.missions"
        @edit="(mission) => open('edit', mission)"
        @end="(mission) => open('end', mission)"
        @remove="(mission) => (removingMission = mission)"
      />
      <p v-else class="card empty">
        Personne sur ce projet. Affectez un consultant pour commencer.
      </p>

      <section class="card objective" aria-labelledby="objective-title">
        <h2 id="objective-title">Objectif et contexte</h2>
        <MarkdownText :text="project.description || 'Aucune description.'" />
        <p><b>Technologies :</b> {{ project.skills.join(', ') || 'Non renseigné' }}</p>
        <p class="hint">Sur les CV : {{ project.cv_label }}</p>
      </section>

      <ProjectDialog
        :open="editing"
        :project="project"
        :pending="pending"
        :error="refusal"
        :suggest="suggestSkillNames"
        @save="save"
        @close="editing = false"
      />
      <MissionDialog
        :open="missionForm !== null"
        :mission="missionForm?.mission"
        :consultants="consultants"
        :default-start="project.start_on"
        :pending="pending"
        :error="refusal"
        @save="saveMission"
        @close="missionForm = null"
      />
      <MissionEndDialog
        :mission="ending"
        :pending="pending"
        :error="refusal"
        @save="endMission"
        @close="ending = null"
      />
      <ConfirmDialog
        :open="removingMission !== null"
        title="Retirer du projet ?"
        confirm-label="Retirer du projet"
        :confirm-icon="CircleMinus"
        :cancel-icon="Undo2"
        @confirm="removeMission"
        @cancel="removingMission = null"
      >
        <p>
          La mission de <b>{{ removingMission?.consultant_name }}</b> est supprimée et quitte son
          CV, avec ce que le consultant y a décrit. Si elle est simplement finie, choisissez plutôt
          « Terminer la mission ».
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        :open="removingProject"
        title="Supprimer ce projet ?"
        confirm-label="Supprimer le projet"
        :confirm-icon="Trash2"
        :cancel-icon="Undo2"
        @confirm="removeProject"
        @cancel="removingProject = false"
      >
        <p>
          <b>{{ project.name }}</b> n’a aucune mission : il disparaît de la fiche du client.
        </p>
      </ConfirmDialog>
    </template>
  </section>
</template>

<style scoped lang="scss">
.crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.875rem;

  a {
    color: var(--color-primary);
    font-weight: 700;
  }
}

.client {
  color: inherit;
}

.missions {
  margin-bottom: 1.25rem;
}

.objective {
  p {
    margin: 0.75rem 0 0;
  }

  h2 + * {
    margin-top: 0;
  }
}
</style>
