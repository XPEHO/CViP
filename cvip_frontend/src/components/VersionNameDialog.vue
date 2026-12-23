<script setup lang="ts">
/** Window that names a version and gives it a client: to duplicate it, or to rename it. */
import { computed, ref, useId, watch } from 'vue'
import type { Component } from 'vue'
import { Undo2 } from '@lucide/vue'
import type { VersionSummary } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'

const props = defineProps<{
  open: boolean
  title: string
  confirmLabel: string
  confirmIcon: Component
  /** Name offered. */
  name: string
  /** Client offered, `null` for none. */
  client: VersionSummary['client']
  /** Clients to choose from; no choice when absent, the client of a sent version being settled. */
  clients?: { id: string; name: string }[]
  hint?: string
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{
  submit: [values: { name: string; client_id?: string | null }]
  close: []
}>()

const formId = useId()
const typedName = ref('')
const clientId = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    typedName.value = props.name
    clientId.value = props.client?.id ?? ''
  },
  { immediate: true },
)

/** Clients offered, the current one included even when it was archived since. */
const options = computed(() => {
  const { clients = [], client } = props
  return client && !clients.some(({ id }) => id === client.id) ? [client, ...clients] : clients
})

/** Sends the name and the client chosen. */
function submit(): void {
  emit('submit', {
    name: typedName.value.trim(),
    ...(props.clients ? { client_id: clientId.value || null } : {}),
  })
}
</script>

<template>
  <ModalDialog :open="open" :title="title" @close="emit('close')">
    <form :id="formId" class="naming" @submit.prevent="submit">
      <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
      <div class="field">
        <label :for="`${formId}-name`">Nom</label>
        <input :id="`${formId}-name`" v-model="typedName" type="text" required maxlength="200" />
      </div>
      <div v-if="clients" class="field">
        <label :for="`${formId}-client`">Client</label>
        <select :id="`${formId}-client`" v-model="clientId">
          <option value="">Aucun client</option>
          <option v-for="option in options" :key="option.id" :value="option.id">
            {{ option.name }}
          </option>
        </select>
      </div>
      <p v-if="hint" class="hint">{{ hint }}</p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" class="btn btn--primary" :form="formId" :disabled="pending">
        <component :is="confirmIcon" aria-hidden="true" :size="16" />{{ confirmLabel }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.naming {
  display: grid;
  gap: 1rem;

  .field,
  p {
    margin: 0;
  }
}
</style>
