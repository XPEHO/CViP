<script setup lang="ts">
/** Window that confirms the deletion of an archived version for good. */
import { Trash2 } from '@lucide/vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

defineProps<{
  open: boolean
  /** Name of the version. */
  name: string
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <ConfirmDialog
    :open="open"
    title="Supprimer définitivement ?"
    confirm-label="Supprimer"
    :confirm-icon="Trash2"
    cancel-label="Garder la version"
    :pending="pending"
    :error="error"
    @confirm="emit('confirm')"
    @cancel="emit('cancel')"
  >
    <p>
      « {{ name }} » et l’historique de ses consultations seront effacés.
      <strong>Cette action ne s’annule pas.</strong>
    </p>
  </ConfirmDialog>
</template>
