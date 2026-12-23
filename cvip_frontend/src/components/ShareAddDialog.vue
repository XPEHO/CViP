<script setup lang="ts">
/** Window that adds recipients to a share, each with a link of their own. */
import { ref, useId, watch } from 'vue'
import { FilePlus, Undo2 } from '@lucide/vue'
import type { NewShare } from '@/api/shares/shares.api'
import ModalDialog from '@/components/ModalDialog.vue'
import ShareRecipientsFieldset from '@/components/ShareRecipientsFieldset.vue'
import { trimmedRecipients } from '@/services/share-text'

const props = defineProps<{
  open: boolean
  /** Name of the version, and its client when there is one. */
  subject: string
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{ submit: [recipients: NewShare['recipients']]; close: [] }>()

const formId = useId()
const recipients = ref([{ name: '', email: '' }])
watch(
  () => props.open,
  (open) => {
    if (open) recipients.value = [{ name: '', email: '' }]
  },
)
</script>

<template>
  <ModalDialog :open="open" title="Ajouter un destinataire" @close="emit('close')">
    <form :id="formId" @submit.prevent="emit('submit', trimmedRecipients(recipients))">
      <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
      <p>{{ subject }}</p>
      <ShareRecipientsFieldset v-model="recipients" />
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" class="btn btn--primary" :form="formId" :disabled="pending">
        <FilePlus aria-hidden="true" :size="16" />
        {{ recipients.length > 1 ? 'Créer les liens' : 'Créer le lien' }}
      </button>
    </template>
  </ModalDialog>
</template>
