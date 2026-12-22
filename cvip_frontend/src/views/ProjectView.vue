<script setup lang="ts">
/** Sheet of a project: common description, client, and the missions of the consultants on it. */
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { listConsultants } from '@/api/cv/cv.api'
import { createMission, deleteMission, updateMission } from '@/api/missions/missions.api'
import type { Mission, NewMission } from '@/api/missions/missions.api'
import { deleteProject, getProject, updateProject } from '@/api/projects/projects.api'
import type { NewProject, Project } from '@/api/projects/projects.api'
import { suggestSkillNames } from '@/api/referentials/skills.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import MarkdownText from '@/components/MarkdownText.vue'
import MissionForm from '@/components/MissionForm.vue'
import MissionTable from '@/components/MissionTable.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import ProjectForm from '@/components/ProjectForm.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { RouteName } from '@/router/route-name'
import { periodText } from '@/services/period'
import { countOf } from '@/services/text'

const props = defineProps<{ id: string }>()

const router = useRouter()
const { status, pending, attempt } = useActionStatus()
const project = ref<Project | null>(null)
const editing = ref(false)
/** Mission form: open on a new mission (`mission` absent) or on an existing one. */
const missionForm = ref<{ mission?: Mission } | null>(null)
const removingMission = ref<Mission | null>(null)
const removingProject = ref(false)
const consultants = ref<{ id: string; name: string }[]>([])
const descriptionHeading = ref<HTMLHeadingElement | null>(null)
const missionsHeading = ref<HTMLHeadingElement | null>(null)

/** Paragraph under the title of the missions. */
const missionCount = computed(() =>
  countOf(project.value?.missions.length ?? 0, 'mission', 'missions'),
)

/** Closes the project form and puts the focus back on the description it replaced. */
async function closeEditor(): Promise<void> {
  editing.value = false
  await nextTick()
  descriptionHeading.value?.focus()
}

/** Closes the mission form and puts the focus back on the heading of the missions. */
async function closeMissionForm(): Promise<void> {
  missionForm.value = null
  await nextTick()
  missionsHeading.value?.focus()
}

/** Loads the sheet. */
async function load(): Promise<void> {
  editing.value = false
  missionForm.value = null
  await attempt(async () => {
    project.value = await getProject(props.id)
  })
}

/** Brings the sheet up to date after a refusal that shows it is out of date; the refusal stays on screen. */
async function resync(): Promise<void> {
  const code = status.value?.code
  if (code === 'PROJECT_NOT_FOUND') {
    project.value = null
  } else if (code === 'MISSION_NOT_FOUND' || code === 'PROJECT_NOT_EMPTY') {
    try {
      project.value = await getProject(props.id)
      missionForm.value = null
    } catch {
      // The sheet stays as it was.
    }
  }
}

/** Saves the project; a refusal keeps the form open with its message. */
async function save({ name, description, start_on, end_on, skills }: NewProject): Promise<void> {
  const saved = await attempt(async () => {
    project.value = await updateProject(props.id, { name, description, start_on, end_on, skills })
  }, 'Projet enregistré.')
  await (saved ? closeEditor() : resync())
}

/** Deletes the project the user confirmed, then goes back to the list. */
async function removeProject(): Promise<void> {
  removingProject.value = false
  const done = await attempt(async () => {
    await deleteProject(props.id)
    await router.push({ name: RouteName.Projects })
  })
  if (!done) await resync()
}

/** Opens the form of a new mission once the consultants are loaded. */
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

/** Adds or changes the mission of the open form; a refusal keeps the form open with its message. */
async function saveMission({ consultant_id, ...values }: NewMission): Promise<void> {
  const mission = missionForm.value?.mission
  const saved = await attempt(
    async () => {
      project.value = mission
        ? await updateMission(mission.id, values)
        : await createMission(props.id, { consultant_id, ...values })
    },
    mission ? 'Mission enregistrée.' : 'Consultant affecté au projet.',
  )
  await (saved ? closeMissionForm() : resync())
}

/** Deletes the mission the user confirmed. */
async function removeMission(): Promise<void> {
  const mission = removingMission.value
  removingMission.value = null
  if (!mission) return
  const done = await attempt(async () => {
    project.value = await deleteMission(mission.id)
  }, 'Mission supprimée.')
  await (done ? closeMissionForm() : resync())
}

watch(() => props.id, load, { immediate: true })
</script>

<template>
  <section class="page">
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <template v-if="project">
      <header class="page-header">
        <div>
          <nav class="page-header__eyebrow" aria-label="Fil d’Ariane">
            <RouterLink :to="{ name: RouteName.Projects }">Projets</RouterLink>
            /
            <RouterLink :to="{ name: RouteName.Client, params: { id: project.client_id } }">
              {{ project.client_name }}
            </RouterLink>
            /
            <span aria-current="page">{{ project.name }}</span>
          </nav>
          <h1>{{ project.name }}</h1>
          <p class="page-header__subtitle tags">
            <PeriodBadge :status="project.status" />
            <span v-if="project.sector_name" class="badge">{{ project.sector_name }}</span>
            <span class="badge">{{ periodText(project.start_on, project.end_on) }}</span>
          </p>
        </div>
        <div class="actions">
          <button v-if="!editing" class="btn" type="button" @click="editing = true">
            Modifier
          </button>
          <button
            v-if="project.missions.length === 0"
            class="btn btn--danger"
            type="button"
            @click="removingProject = true"
          >
            Supprimer
          </button>
        </div>
      </header>

      <div class="panel-columns">
        <ProjectForm
          v-if="editing"
          title="Modifier le projet"
          submit-label="Enregistrer"
          :project="project"
          :pending="pending"
          :suggest="suggestSkillNames"
          @submit="save"
          @cancel="closeEditor"
        />
        <section v-else class="card" aria-labelledby="description-title">
          <h2 id="description-title" ref="descriptionHeading" tabindex="-1">Description commune</h2>
          <MarkdownText :text="project.description || 'Aucune description.'" />
          <h3>Produits et technologies</h3>
          <ul v-if="project.skills.length" class="tags" aria-label="Produits et technologies">
            <li v-for="skill in project.skills" :key="skill" class="badge">{{ skill }}</li>
          </ul>
          <p v-else>Non renseigné</p>
        </section>

        <section class="card" aria-labelledby="client-title">
          <h2 id="client-title">Client</h2>
          <dl>
            <dt>Nom</dt>
            <dd>{{ project.client_name }}</dd>
            <dt>Responsable d’affaires</dt>
            <dd>{{ project.owner_name }}</dd>
            <dt>Libellé autorisé sur les CV</dt>
            <dd>{{ project.cv_label }}</dd>
          </dl>
          <p class="hint">Le libellé suit la règle de présentation choisie sur la fiche client.</p>
        </section>
      </div>

      <section class="card missions" aria-labelledby="missions-title">
        <div class="missions__head">
          <div>
            <h2 id="missions-title" ref="missionsHeading" tabindex="-1">
              Consultants sur le projet
            </h2>
            <p class="hint">{{ missionCount }}</p>
          </div>
          <button v-if="!missionForm" class="btn" type="button" @click="openMissionForm">
            Affecter un consultant
          </button>
        </div>
        <MissionForm
          v-if="missionForm"
          :key="missionForm.mission?.id ?? 'new'"
          :mission="missionForm.mission"
          :consultants="consultants"
          :default-start="project.start_on"
          :pending="pending"
          @submit="saveMission"
          @cancel="closeMissionForm"
        />
        <MissionTable
          v-if="project.missions.length"
          :missions="project.missions"
          @edit="(mission) => (missionForm = { mission })"
          @remove="(mission) => (removingMission = mission)"
        />
        <p v-else>Aucun consultant sur ce projet.</p>
      </section>

      <ConfirmDialog
        :open="removingMission !== null"
        title="Supprimer cette mission ?"
        confirm-label="Supprimer"
        cancel-label="Garder"
        @confirm="removeMission"
        @cancel="removingMission = null"
      >
        <p>
          La mission de {{ removingMission?.consultant_name }} sera supprimée définitivement, avec
          ce que le consultant y a décrit. Pour une mission achevée, renseignez plutôt sa fin
          réelle.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        :open="removingProject"
        title="Supprimer ce projet ?"
        confirm-label="Supprimer"
        cancel-label="Garder"
        @confirm="removeProject"
        @cancel="removingProject = false"
      >
        <p>{{ project.name }} sera supprimé définitivement.</p>
      </ConfirmDialog>
    </template>
  </section>
</template>

<style scoped lang="scss">
h3 {
  margin: 1rem 0 0.5rem;
  font-size: 0.875rem;
}

dl {
  margin: 0;

  dt {
    color: var(--color-muted);
    font-size: 0.75rem;
  }

  dd {
    margin: 0 0 0.75rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
}

.missions {
  margin-top: 1rem;

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
    }

    p {
      margin: 0;
    }
  }
}
</style>
