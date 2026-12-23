<script setup lang="ts">
/** State of a draft of the CV, « Annuler » and « Enregistrer », the latter submitting the form around it. */
import { Save, Undo2 } from '@lucide/vue'

defineProps<{
  /** Whether something typed is not saved. */
  dirty: boolean
  /** Whether a save is running. */
  pending: boolean
}>()
const emit = defineEmits<{ revert: [] }>()
</script>

<template>
  <span :class="['state', 'state--header', { 'state--dirty': dirty }]">{{
    dirty ? 'Modifications non enregistrées' : 'Enregistré'
  }}</span>
  <button type="button" class="btn" :disabled="!dirty" @click="emit('revert')">
    <Undo2 aria-hidden="true" :size="16" />Annuler
  </button>
  <button type="submit" class="btn btn--primary" :disabled="!dirty || pending">
    <Save aria-hidden="true" :size="16" />Enregistrer
  </button>
</template>

<style scoped lang="scss">
.state {
  color: var(--color-muted);
  font-size: 0.875rem;

  &--dirty {
    color: var(--color-warning);
    font-weight: 700;
  }

  // On a phone the buttons say it; the words stay for a screen reader.
  @media (width <= 40rem) {
    &--header {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
}
</style>
