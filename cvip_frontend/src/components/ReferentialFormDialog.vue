<script setup lang="ts">
/** Window that adds or changes an item of a referential: its fields, « Annuler » and « Enregistrer ». */
import { Save, Undo2 } from '@lucide/vue'
import { useId } from 'vue'
import ModalDialog from '@/components/ModalDialog.vue'

defineProps<{
  open: boolean
  title: string
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: []; close: [] }>()
const formId = useId()
</script>

<template>
  <ModalDialog :open="open" :title="title" @close="emit('close')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="open" :id="formId" @submit.prevent="emit('save')">
      <slot />
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" :form="formId" class="btn btn--primary" :disabled="pending">
        <Save aria-hidden="true" :size="16" />Enregistrer
      </button>
    </template>
  </ModalDialog>
</template>
