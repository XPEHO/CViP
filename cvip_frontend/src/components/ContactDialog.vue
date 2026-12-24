<script setup lang="ts">
/** Window that adds or changes a contact of a client; it sends its values and calls nothing. */
import { Save, Undo2, Trash2 } from '@lucide/vue'
import type { ClientContact, ContactValues } from '@/api/clients/clients.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { blankToNull } from '@/utils/form-value'
import { useDialogForm } from '@/composables/useDialogForm'

const props = defineProps<{
  open: boolean
  /** Contact being edited; absent for a new one. */
  contact?: ClientContact
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: [values: ContactValues]; remove: []; close: [] }>()

/** Values the window opens with. */
const initial = () => ({
  name: props.contact?.name ?? '',
  job_title: props.contact?.job_title ?? '',
  email: props.contact?.email ?? '',
  phone: props.contact?.phone ?? '',
})
const form = useDialogForm(() => props.open, initial)

/** Sends the values typed. */
function submit(): void {
  emit('save', {
    name: form.name.trim(),
    job_title: blankToNull(form.job_title),
    email: blankToNull(form.email),
    phone: blankToNull(form.phone),
  })
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="contact ? 'Modifier le contact' : 'Ajouter un contact'"
    @close="emit('close')"
  >
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="open" id="contact-form" class="contact-form" @submit.prevent="submit">
      <div class="field">
        <label for="contact-name">Nom</label>
        <input
          id="contact-name"
          v-model="form.name"
          type="text"
          required
          maxlength="150"
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="contact-job-title">Fonction (facultatif)</label>
        <input
          id="contact-job-title"
          v-model="form.job_title"
          type="text"
          maxlength="150"
          autocomplete="off"
        />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="contact-email">E-mail (facultatif)</label>
          <input
            id="contact-email"
            v-model="form.email"
            type="email"
            maxlength="254"
            autocomplete="off"
          />
        </div>
        <div class="field">
          <label for="contact-phone">Téléphone (facultatif)</label>
          <input
            id="contact-phone"
            v-model="form.phone"
            type="tel"
            maxlength="30"
            autocomplete="off"
          />
        </div>
      </div>
      <button v-if="contact" type="button" class="btn btn--danger" @click="emit('remove')">
        <Trash2 aria-hidden="true" :size="16" />Supprimer ce contact
      </button>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="contact-form" class="btn btn--primary" :disabled="pending">
        <Save aria-hidden="true" :size="16" />Enregistrer
      </button>
    </template>
  </ModalDialog>
</template>
