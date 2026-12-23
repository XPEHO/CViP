<script setup lang="ts">
/** Window that gives an access to the author of a request, until the date of the others or for some days. */
import { ref, useId, watch } from 'vue'
import { Undo2, UserCheck } from '@lucide/vue'
import type { AccessRequest } from '@/api/shares/shares.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { formatDay } from '@/utils/date'

const props = defineProps<{
  /** Request answered, `null` while the window is closed. */
  request: AccessRequest | null
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{
  /** Days of access, `null` for the date of the others. */
  submit: [days: number | null]
  close: []
}>()

const formId = useId()
const days = ref<number | null>(null)
watch(
  () => props.request,
  (request) => {
    if (request) days.value = request.share.ended ? 30 : null
  },
)
</script>

<template>
  <ModalDialog :open="request !== null" title="Donner l’accès" @close="emit('close')">
    <form v-if="request" :id="formId" @submit.prevent="emit('submit', days)">
      <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
      <p>
        <strong>{{ request.name }}</strong>, {{ request.company }}, {{ request.email }}
      </p>
      <p>demande à voir « {{ request.version.name }} ».</p>
      <div class="field">
        <label :for="`${formId}-days`">Accès ouvert</label>
        <select :id="`${formId}-days`" v-model="days">
          <option v-if="!request.share.ended" :value="null">
            Jusqu’au {{ formatDay(request.share.expires_at) }}, comme les autres
          </option>
          <option :value="7">7 jours</option>
          <option :value="30">30 jours</option>
        </select>
      </div>
      <p v-if="request.share.ended" class="hint">
        Le partage d’origine est terminé : cette personne reçoit un nouveau partage.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" class="btn btn--primary" :form="formId" :disabled="pending">
        <UserCheck aria-hidden="true" :size="16" />Donner l’accès
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
select {
  width: 100%;
}
</style>
