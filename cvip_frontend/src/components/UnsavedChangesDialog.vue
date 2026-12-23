<script setup lang="ts">
/** Window shown when a page is left with unsaved changes: save and leave, leave without saving, or stay (the safe choice, focused). */
import { Save } from '@lucide/vue'
import ModalDialog from '@/components/ModalDialog.vue'

defineProps<{
  /** Whether the question is asked. */
  open: boolean
  /** Whether the save is running. */
  pending?: boolean
}>()
const emit = defineEmits<{ stay: []; leave: []; save: [] }>()
</script>

<template>
  <ModalDialog :open="open" title="Quitter sans enregistrer ?" @close="emit('stay')">
    <p>Vos dernières modifications ne sont pas enregistrées.</p>
    <template #actions>
      <button type="button" class="btn btn--danger" @click="emit('leave')">
        Ne pas enregistrer
      </button>
      <button type="button" class="btn" data-autofocus @click="emit('stay')">Rester ici</button>
      <button type="button" class="btn btn--primary" :disabled="pending" @click="emit('save')">
        <Save aria-hidden="true" :size="16" />Enregistrer et quitter
      </button>
    </template>
  </ModalDialog>
</template>
