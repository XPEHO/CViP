<script setup lang="ts">
/** Window that confirms the archiving of a version, naming those whose access it cuts. */
import { computed } from 'vue'
import { Archive } from '@lucide/vue'
import type { Share } from '@/api/shares/shares.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { openRecipients } from '@/services/share-text'

const props = defineProps<{
  open: boolean
  /** Name of the version. */
  name: string
  shares: Share[]
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

/** Recipients whose access the archiving cuts. */
const cut = computed(() =>
  new Intl.ListFormat('fr').format(
    openRecipients(props.shares, new Date()).map((recipient) => recipient.name),
  ),
)
</script>

<template>
  <ConfirmDialog
    :open="open"
    title="Archiver cette version ?"
    confirm-label="Archiver"
    :confirm-icon="Archive"
    cancel-label="Ne pas archiver"
    :pending="pending"
    :error="error"
    @confirm="emit('confirm')"
    @cancel="emit('cancel')"
  >
    <p>
      « {{ name }} »
      <template v-if="cut"
        >est encore ouverte à <strong>{{ cut }}</strong>. Ces accès seront coupés.</template
      >
      <template v-else>n’est ouverte à personne en ce moment.</template>
    </p>
    <p>
      Vous pourrez toujours la relire et la dupliquer. Les demandes d’accès en attente seront
      refusées.
    </p>
  </ConfirmDialog>
</template>
