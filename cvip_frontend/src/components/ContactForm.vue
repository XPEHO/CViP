<script setup lang="ts">
/** Form of a client contact, to add one or to edit one; it sends its values and calls nothing. */
import { onMounted, reactive, ref, useId } from 'vue'
import type { ClientContact, ContactValues } from '@/api/clients/clients.api'
import { blankToNull } from '@/utils/form-value'

const props = defineProps<{
  /** Heading of the form. */
  title: string
  submitLabel: string
  /** Contact being edited; absent for a new one. */
  contact?: ClientContact
  pending: boolean
}>()
const emit = defineEmits<{ submit: [values: ContactValues]; cancel: [] }>()

const headingId = useId()
const heading = ref<HTMLHeadingElement | null>(null)

const form = reactive({
  name: props.contact?.name ?? '',
  job_title: props.contact?.job_title ?? '',
  email: props.contact?.email ?? '',
  phone: props.contact?.phone ?? '',
})

/** Sends the values typed. */
function submit(): void {
  emit('submit', {
    name: form.name.trim(),
    job_title: blankToNull(form.job_title),
    email: blankToNull(form.email),
    phone: blankToNull(form.phone),
  })
}

// The form appears on request: its heading takes the focus so the keyboard and screen reader land on it.
onMounted(() => heading.value?.focus())
</script>

<template>
  <form class="card contact-form" :aria-labelledby="headingId" @submit.prevent="submit">
    <h3 :id="headingId" ref="heading" tabindex="-1">{{ title }}</h3>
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
      <input id="contact-phone" v-model="form.phone" type="tel" maxlength="30" autocomplete="off" />
    </div>
    <div class="actions">
      <button class="btn btn--primary" type="submit" :disabled="pending">{{ submitLabel }}</button>
      <button class="btn" type="button" @click="emit('cancel')">Annuler</button>
    </div>
  </form>
</template>
