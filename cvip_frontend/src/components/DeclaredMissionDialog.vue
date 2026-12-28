<script setup lang="ts">
/** Window that creates the mission a consultant added to their CV, with its client and project when they are missing; it calls nothing. */
import { computed, watch } from 'vue'
import { Plus, Undo2 } from '@lucide/vue'
import type { ClientName } from '@/api/clients/clients.api'
import type { DeclaredMission, DeclaredMissionValues } from '@/api/missions/missions.api'
import type { ProjectSummary } from '@/api/projects/projects.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { foldText } from '@/services/text'
import { localDate } from '@/utils/date'

const props = defineProps<{
  /** Mission to create; `null` while the window is closed. */
  mission: DeclaredMission | null
  /** Active clients to choose from. */
  clients: ClientName[]
  projects: ProjectSummary[]
  pending: boolean
  /** Why the creation was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: [values: DeclaredMissionValues]; close: [] }>()

/** Latest start: a mission still to come would leave the CV of the consultant. */
const today = localDate(new Date())

/** Choice of a client or a project to create. */
const NEW = 'new'

/** Client the consultant meant: the one they chose, or one of the name they wrote. */
const sameClient = computed(() => {
  const { mission } = props
  return props.clients.find(({ id, name }) =>
    mission?.client_id
      ? id === mission.client_id
      : foldText(name) === foldText(mission?.client_name ?? ''),
  )
})
/** Whether the client can be created: only under a name the consultant wrote and that no client has. */
const clientMissing = computed(() => !props.mission?.client_id && !sameClient.value)

/** Projects of a client, the ended ones last. */
const projectsOf = (clientId: string): ProjectSummary[] =>
  props.projects
    .filter(({ client_id }) => client_id === clientId)
    .toSorted((a, b) => Number(a.status === 'ended') - Number(b.status === 'ended'))

/** Project offered for a client: that of the name the consultant wrote, a new one if they wrote another, else an open one. */
function projectFor(clientId: string): string {
  const typed = props.mission?.project_name
  const projects = projectsOf(clientId)
  const offered = typed
    ? projects.find(({ name }) => foldText(name) === foldText(typed))
    : projects.find(({ status }) => status !== 'ended')
  return offered?.id ?? NEW
}

/** Values the window opens with. */
const initial = () => {
  const client = sameClient.value?.id ?? (clientMissing.value ? NEW : '')
  return {
    client,
    project: projectFor(client),
    project_name: props.mission?.project_name ?? '',
    role: (props.mission?.role ?? '').slice(0, 150),
    start_on: props.mission?.start_on ?? '',
    planned_end_on: '',
    occupancy: 100,
  }
}
const form = useDialogForm(() => props.mission !== null, initial)
const choices = computed(() => projectsOf(form.client))
watch(
  () => form.client,
  (client) => {
    // The project chosen belongs to the former client.
    if (form.project !== NEW && !choices.value.some(({ id }) => id === form.project))
      form.project = projectFor(client)
  },
)

/** Sends the values typed. */
function submit(): void {
  const isNew = form.project === NEW
  emit('save', {
    client_id: form.client === NEW ? null : form.client,
    project_id: isNew ? null : form.project,
    project_name: isNew ? form.project_name.trim() : null,
    role: form.role.trim(),
    occupancy: form.occupancy,
    start_on: form.start_on,
    planned_end_on: form.planned_end_on || null,
  })
}
</script>

<template>
  <ModalDialog :open="mission !== null" title="Créer la mission" @close="emit('close')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="mission" id="declared-mission-form" @submit.prevent="submit">
      <p>
        <b>{{ mission.consultant_name }}</b> a saisi cette mission sur son CV. Vérifiez-la avant de
        la créer.
      </p>
      <div class="field-row">
        <div class="field">
          <label for="declared-client">Client</label>
          <select id="declared-client" v-model="form.client" required>
            <option value="" disabled>Choisir</option>
            <option v-for="client in clients" :key="client.id" :value="client.id">
              {{ client.name }}
            </option>
            <option v-if="clientMissing" :value="NEW">
              Nouveau client « {{ mission.client_name }} »
            </option>
          </select>
        </div>
        <div class="field">
          <label for="declared-project">Projet</label>
          <select id="declared-project" v-model="form.project" required>
            <option v-for="project in choices" :key="project.id" :value="project.id">
              {{ project.name }}{{ project.status === 'ended' ? ' (terminé)' : '' }}
            </option>
            <option :value="NEW">Nouveau projet</option>
          </select>
        </div>
      </div>
      <p v-if="form.client === NEW" class="hint">
        Ce client sera créé avec ce seul nom : complétez ensuite sa fiche.
      </p>
      <div v-if="form.project === NEW" class="field">
        <label for="declared-project-name">Nom du projet</label>
        <input
          id="declared-project-name"
          v-model="form.project_name"
          required
          maxlength="200"
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="declared-role">Rôle</label>
        <input id="declared-role" v-model="form.role" required maxlength="150" autocomplete="off" />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="declared-start">Début</label>
          <input id="declared-start" v-model="form.start_on" type="date" required :max="today" />
        </div>
        <div class="field">
          <label for="declared-end">Fin prévue (facultatif)</label>
          <input
            id="declared-end"
            v-model="form.planned_end_on"
            type="date"
            :min="form.start_on || undefined"
          />
        </div>
      </div>
      <div class="field">
        <label for="declared-occupancy">Occupation en %</label>
        <input
          id="declared-occupancy"
          v-model.number="form.occupancy"
          type="number"
          required
          min="1"
          max="100"
        />
      </div>
      <p class="hint">
        Sur son CV, le poste, le client et les dates suivront cette mission. Ses textes ne changent
        pas.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button
        type="submit"
        form="declared-mission-form"
        class="btn btn--primary"
        :disabled="pending"
      >
        <Plus aria-hidden="true" :size="16" />Créer la mission
      </button>
    </template>
  </ModalDialog>
</template>
