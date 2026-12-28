<script setup lang="ts">
/** Confirmation asked before an item of a referential is disabled. */
import { CircleOff, Undo2 } from '@lucide/vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

defineProps<{
  /** Name of the item, `null` while nothing is asked. */
  name: string | null
  pending: boolean
  error: string | null
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <ConfirmDialog
    :open="name !== null"
    title="Désactiver cette entrée ?"
    confirm-label="Désactiver"
    :confirm-icon="CircleOff"
    :cancel-icon="Undo2"
    :pending="pending"
    :error="error"
    @confirm="emit('confirm')"
    @cancel="emit('cancel')"
  >
    <p>
      <b>{{ name }}</b> n’apparaîtra plus dans les listes. Les CV déjà remplis ne changent pas.
    </p>
  </ConfirmDialog>
</template>
