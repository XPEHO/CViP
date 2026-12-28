<script setup lang="ts">
/** Window of a mission as the commercial sets it: consultant, role, dates and share of time; it calls nothing. */
import { computed } from 'vue'
import { Save, Undo2 } from '@lucide/vue'
import type { Mission, NewMission } from '@/api/missions/missions.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { useDialogForm } from '@/composables/useDialogForm'

const props = defineProps<{
  open: boolean
  /** Mission being edited; absent for a new one. */
  mission?: Mission
  /** Consultants that can be chosen; unused when editing, as the consultant of a mission never changes. */
  consultants?: { id: string; name: string; free?: boolean; availability?: string }[]
  /** Projects to choose from; absent when the window opens from the sheet of one. */
  projects?: { id: string; name: string; client_name: string }[]
  /** Start date offered for a new mission. */
  defaultStart?: string
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
/** `projectId` is empty when the window does not ask for a project. */
const emit = defineEmits<{ save: [values: NewMission, projectId: string]; close: [] }>()

/** Values the window opens with. */
const initial = () => ({
  consultant_id: props.mission?.consultant_id ?? '',
  project_id: '',
  role: props.mission?.role ?? '',
  occupancy: props.mission?.occupancy ?? 100,
  start_on: props.mission?.start_on ?? props.defaultStart ?? '',
  planned_end_on: props.mission?.planned_end_on ?? '',
  actual_end_on: props.mission?.actual_end_on ?? '',
})
const form = useDialogForm(() => props.open, initial)
/** Consultant chosen, with when they are free. */
const chosen = computed(() => props.consultants?.find(({ id }) => id === form.consultant_id))

/** Sends the values typed. */
function submit(): void {
  const values = {
    consultant_id: form.consultant_id,
    role: form.role.trim(),
    occupancy: form.occupancy,
    start_on: form.start_on,
    planned_end_on: form.planned_end_on || null,
    actual_end_on: form.actual_end_on || null,
  }
  emit('save', values, form.project_id)
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="mission ? 'Modifier la mission' : 'Affecter un consultant'"
    @close="emit('close')"
  >
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="open" id="mission-form" class="mission-form" @submit.prevent="submit">
      <p v-if="mission">
        <b>{{ mission.consultant_name }}</b>
      </p>
      <div v-else class="field-row">
        <div class="field">
          <label for="mission-consultant">Consultant</label>
          <select id="mission-consultant" v-model="form.consultant_id" required>
            <option value="" disabled>Choisir un consultant</option>
            <option v-for="consultant in consultants" :key="consultant.id" :value="consultant.id">
              {{ consultant.name }}
            </option>
          </select>
        </div>
        <div v-if="projects" class="field">
          <label for="mission-project">Projet</label>
          <select id="mission-project" v-model="form.project_id" required>
            <option value="" disabled>Choisir un projet</option>
            <option v-for="project in projects" :key="project.id" :value="project.id">
              {{ project.name }}, {{ project.client_name }}
            </option>
          </select>
        </div>
      </div>
      <output v-if="chosen?.availability" class="availability">
        <span :class="['badge', { 'badge--success': chosen.free }]">{{ chosen.availability }}</span>
      </output>
      <div class="field">
        <label for="mission-role">Rôle</label>
        <input
          id="mission-role"
          v-model="form.role"
          type="text"
          required
          maxlength="150"
          autocomplete="off"
        />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="mission-start">Début</label>
          <input id="mission-start" v-model="form.start_on" type="date" required />
        </div>
        <div class="field">
          <label for="mission-planned-end">Fin prévue (facultatif)</label>
          <input
            id="mission-planned-end"
            v-model="form.planned_end_on"
            type="date"
            :min="form.start_on || undefined"
          />
        </div>
        <div v-if="mission" class="field">
          <label for="mission-actual-end">Fin réelle (facultatif)</label>
          <input
            id="mission-actual-end"
            v-model="form.actual_end_on"
            type="date"
            :min="form.start_on || undefined"
          />
        </div>
      </div>
      <div class="field">
        <label for="mission-occupancy">Occupation en %</label>
        <input
          id="mission-occupancy"
          v-model.number="form.occupancy"
          type="number"
          required
          min="1"
          max="100"
        />
      </div>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="mission-form" class="btn btn--primary" :disabled="pending">
        <Save aria-hidden="true" :size="16" />Enregistrer
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.availability {
  display: block;
  margin-bottom: 0.875rem;
}
</style>
