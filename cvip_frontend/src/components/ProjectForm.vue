<script setup lang="ts">
/** Form of a project, to create one for a client or to edit one; it sends its values and calls nothing. */
import { onMounted, reactive, ref, useId } from 'vue'
import type { NewProject, Project } from '@/api/projects/projects.api'
import SkillPicker from '@/components/SkillPicker.vue'

const props = defineProps<{
  /** Heading of the form. */
  title: string
  submitLabel: string
  /** Clients that can be chosen; unused when editing, as the client of a project never changes. */
  clients?: { id: string; name: string }[]
  /** Client chosen for a new project. */
  defaultClientId?: string
  /** Project being edited; absent for a new one. */
  project?: Project
  pending: boolean
  /** Names of the referential skills matching a query. */
  suggest: (query: string) => Promise<string[]>
}>()
const emit = defineEmits<{ submit: [values: NewProject]; cancel: [] }>()

const headingId = useId()
const heading = ref<HTMLHeadingElement | null>(null)
const picker = ref<InstanceType<typeof SkillPicker> | null>(null)

const form = reactive({
  client_id: props.project?.client_id ?? props.defaultClientId ?? '',
  name: props.project?.name ?? '',
  description: props.project?.description ?? '',
  start_on: props.project?.start_on ?? '',
  end_on: props.project?.end_on ?? '',
  skills: [...(props.project?.skills ?? [])],
})

/** Sends the values typed. */
function submit(): void {
  picker.value?.commit()
  emit('submit', {
    client_id: form.client_id,
    name: form.name.trim(),
    description: form.description.trim(),
    start_on: form.start_on,
    end_on: form.end_on || null,
    skills: [...form.skills],
  })
}

// The form appears on request: its heading takes the focus so the keyboard and screen reader land on it.
onMounted(() => heading.value?.focus())
</script>

<template>
  <form class="card project-form" :aria-labelledby="headingId" @submit.prevent="submit">
    <h2 :id="headingId" ref="heading" tabindex="-1">{{ title }}</h2>
    <div v-if="!project" class="field">
      <label for="project-client">Client</label>
      <select id="project-client" v-model="form.client_id" required>
        <option value="" disabled>Choisir un client</option>
        <option v-for="client in clients" :key="client.id" :value="client.id">
          {{ client.name }}
        </option>
      </select>
    </div>
    <div class="field">
      <label for="project-name">Nom du projet</label>
      <input
        id="project-name"
        v-model="form.name"
        type="text"
        required
        maxlength="200"
        autocomplete="off"
      />
    </div>
    <div class="field">
      <label for="project-description">Objectif et contexte (facultatif)</label>
      <textarea
        id="project-description"
        v-model="form.description"
        rows="5"
        aria-describedby="project-description-hint"
      ></textarea>
      <span id="project-description-hint" class="hint">
        Description commune : les consultants du projet la lisent sur leur mission.
      </span>
    </div>
    <SkillPicker
      id="project-skill"
      ref="picker"
      v-model="form.skills"
      label="Produits et technologies (facultatif)"
      :suggest="suggest"
    />
    <div class="field-row">
      <div class="field">
        <label for="project-start">Début</label>
        <input id="project-start" v-model="form.start_on" type="date" required />
      </div>
      <div class="field">
        <label for="project-end">Fin (facultatif)</label>
        <input
          id="project-end"
          v-model="form.end_on"
          type="date"
          :min="form.start_on || undefined"
        />
      </div>
    </div>
    <div class="actions">
      <button class="btn btn--primary" type="submit" :disabled="pending">{{ submitLabel }}</button>
      <button class="btn" type="button" @click="emit('cancel')">Annuler</button>
    </div>
  </form>
</template>
