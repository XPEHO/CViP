<script setup lang="ts">
/** Window that asks to confirm an action that removes or cuts something; the safe choice (cancel) has the focus and Escape cancels. */
import type { Component } from 'vue'
import ModalDialog from '@/components/ModalDialog.vue'

withDefaults(
  defineProps<{
    /** Whether the window is shown. */
    open: boolean
    title: string
    /** Name of the action, never « OK ». */
    confirmLabel: string
    confirmIcon?: Component
    /** Sign drawn before the text of the cancel button. */
    cancelIcon?: Component
    cancelLabel?: string
    /** Whether the action is running: it is not asked twice. */
    pending?: boolean
    /** Why the action was refused. */
    error?: string | null
  }>(),
  { confirmIcon: undefined, cancelIcon: undefined, cancelLabel: 'Ne rien changer', error: null },
)
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <ModalDialog :open="open" :title="title" @close="emit('cancel')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <slot />
    <template #actions>
      <button type="button" class="btn" data-autofocus @click="emit('cancel')">
        <component :is="cancelIcon" v-if="cancelIcon" aria-hidden="true" :size="16" />
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="btn btn--destructive"
        :disabled="pending"
        @click="emit('confirm')"
      >
        <component :is="confirmIcon" v-if="confirmIcon" aria-hidden="true" :size="16" />
        {{ confirmLabel }}
      </button>
    </template>
  </ModalDialog>
</template>
