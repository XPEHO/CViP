<script setup lang="ts">
/** Window that creates a project for a client or edits one; it sends its values and calls nothing. */
import { ref } from 'vue'
import { Save, Undo2 } from '@lucide/vue'
import type { NewProject, Project } from '@/api/projects/projects.api'
import ModalDialog from '@/components/ModalDialog.vue'
import SkillPicker from '@/components/SkillPicker.vue'
import { useDialogForm } from '@/composables/useDialogForm'

const props = defineProps<{
  open: boolean
  /** Project being edited; absent for a new one. */
  project?: Project
  /** Clients that can be chosen; unused when editing, as the client of a project never changes. */
  clients?: { id: string; name: string }[]
  /** Client chosen for a new project. */
  defaultClientId?: string
  pending: boolean
  /** Why the save was refused. */
  error: string | null
  /** Names of the referential skills matching a query. */
  suggest: (query: string) => Promise<string[]>
}>()
const emit = defineEmits<{ save: [values: NewProject]; close: [] }>()

const picker = ref<InstanceType<typeof SkillPicker> | null>(null)

/** Values the window opens with. */
const initial = () => ({
  client_id: props.project?.client_id ?? props.defaultClientId ?? '',
  name: props.project?.name ?? '',
  description: props.project?.description ?? '',
  start_on: props.project?.start_on ?? '',
  end_on: props.project?.end_on ?? '',
  skills: [...(props.project?.skills ?? [])],
})
const form = useDialogForm(() => props.open, initial)

/** Sends the values typed. */
function submit(): void {
  picker.value?.commit()
  emit('save', {
    client_id: form.client_id,
    name: form.name.trim(),
    description: form.description.trim(),
    start_on: form.start_on,
    end_on: form.end_on || null,
    skills: [...form.skills],
  })
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="project ? 'Modifier le projet' : 'Nouveau projet'"
    @close="emit('close')"
  >
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="open" id="project-form" class="project-form" @submit.prevent="submit">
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
      <div v-if="!project" class="field">
        <label for="project-client">Client</label>
        <select id="project-client" v-model="form.client_id" required>
          <option value="" disabled>Choisir un client</option>
          <option v-for="client in clients" :key="client.id" :value="client.id">
            {{ client.name }}
          </option>
        </select>
      </div>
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
      <div class="field">
        <label for="project-description">Objectif et contexte (facultatif)</label>
        <textarea id="project-description" v-model="form.description" rows="3"></textarea>
      </div>
      <SkillPicker
        id="project-skill"
        ref="picker"
        v-model="form.skills"
        label="Technologies (facultatif)"
        hint-behind-icon
        :suggest="suggest"
      />
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="project-form" class="btn btn--primary" :disabled="pending">
        <Save aria-hidden="true" :size="16" />{{ project ? 'Enregistrer' : 'Créer le projet' }}
      </button>
    </template>
  </ModalDialog>
</template>
