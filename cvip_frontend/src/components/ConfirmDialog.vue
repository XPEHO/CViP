<script setup lang="ts">
/** Window that asks to confirm an action that removes or cuts something; the safe choice (cancel) has the focus and Escape cancels. */
import ModalDialog from '@/components/ModalDialog.vue'

withDefaults(
  defineProps<{
    /** Whether the window is shown. */
    open: boolean
    title: string
    /** Name of the action, never « OK ». */
    confirmLabel: string
    cancelLabel?: string
  }>(),
  { cancelLabel: 'Ne rien changer' },
)
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <ModalDialog :open="open" :title="title" @close="emit('cancel')">
    <slot />
    <template #actions>
      <button type="button" class="btn" data-autofocus @click="emit('cancel')">
        {{ cancelLabel }}
      </button>
      <button type="button" class="btn btn--destructive" @click="emit('confirm')">
        {{ confirmLabel }}
      </button>
    </template>
  </ModalDialog>
</template>
