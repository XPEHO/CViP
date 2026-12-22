<script setup lang="ts">
/** Form of a mission as the commercial sets it: consultant, role, share of time and dates; it calls nothing. */
import { onMounted, reactive, ref, useId } from 'vue'
import type { Mission, NewMission } from '@/api/missions/missions.api'

const props = defineProps<{
  /** Consultants that can be chosen; unused when editing, as the consultant of a mission never changes. */
  consultants?: { id: string; name: string }[]
  /** Mission being edited; absent for a new one. */
  mission?: Mission
  /** Start date offered for a new mission. */
  defaultStart?: string
  pending: boolean
}>()
const emit = defineEmits<{ submit: [values: NewMission]; cancel: [] }>()

const headingId = useId()
const heading = ref<HTMLHeadingElement | null>(null)

const form = reactive({
  consultant_id: props.mission?.consultant_id ?? '',
  role: props.mission?.role ?? '',
  occupancy: props.mission?.occupancy ?? 100,
  start_on: props.mission?.start_on ?? props.defaultStart ?? '',
  planned_end_on: props.mission?.planned_end_on ?? '',
  actual_end_on: props.mission?.actual_end_on ?? '',
})

/** Sends the values typed. */
function submit(): void {
  emit('submit', {
    consultant_id: form.consultant_id,
    role: form.role.trim(),
    occupancy: form.occupancy,
    start_on: form.start_on,
    planned_end_on: form.planned_end_on || null,
    actual_end_on: form.actual_end_on || null,
  })
}

// The form appears on request: its heading takes the focus so the keyboard and screen reader land on it.
onMounted(() => heading.value?.focus())
</script>

<template>
  <form class="mission-form" :aria-labelledby="headingId" @submit.prevent="submit">
    <h3 :id="headingId" ref="heading" tabindex="-1">
      {{ mission ? `Mission de ${mission.consultant_name}` : 'Affecter un consultant' }}
    </h3>
    <div class="field-row">
      <div v-if="!mission" class="field">
        <label for="mission-consultant">Consultant</label>
        <select id="mission-consultant" v-model="form.consultant_id" required>
          <option value="" disabled>Choisir un consultant</option>
          <option v-for="consultant in consultants" :key="consultant.id" :value="consultant.id">
            {{ consultant.name }}
          </option>
        </select>
      </div>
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
      <div class="field">
        <label for="mission-occupancy">Taux d’occupation (%)</label>
        <input
          id="mission-occupancy"
          v-model.number="form.occupancy"
          type="number"
          required
          min="1"
          max="100"
        />
      </div>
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
      <div class="field">
        <label for="mission-actual-end">Fin réelle (facultatif)</label>
        <input
          id="mission-actual-end"
          v-model="form.actual_end_on"
          type="date"
          :min="form.start_on || undefined"
        />
      </div>
    </div>
    <div class="actions">
      <button class="btn btn--primary" type="submit" :disabled="pending">
        {{ mission ? 'Enregistrer' : 'Affecter' }}
      </button>
      <button class="btn" type="button" @click="emit('cancel')">Annuler</button>
    </div>
  </form>
</template>

<style scoped lang="scss">
.mission-form {
  margin: 1rem 0;
  padding: 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);

  h3 {
    margin: 0 0 0.75rem;
    font-size: 1rem;
  }
}
</style>
