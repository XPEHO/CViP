<script setup lang="ts">
/** Place of the short messages of the application: announced, gone after a few seconds unless pointed at or focused. */
import { onBeforeUnmount, watch } from 'vue'
import { useToast } from '@/composables/useToast'

/** How long a message stays on screen, in milliseconds. */
const DURATION = 6500

const { current, dismiss } = useToast()
let timer: ReturnType<typeof setTimeout> | undefined

/** Keeps the message on screen. */
function hold(): void {
  clearTimeout(timer)
}

/** Counts down again from the full duration. */
function start(): void {
  hold()
  if (current.value) timer = setTimeout(dismiss, DURATION)
}

/** Undoes the action, then removes the message. */
function undo(): void {
  const action = current.value?.undo
  dismiss()
  action?.()
}

watch(current, start)
onBeforeUnmount(hold)
</script>

<template>
  <!-- Always there, even empty: a live region added with its text is not announced everywhere. Not an
    `<output>`, which each page keeps for its own status. -->
  <div
    class="toast-area"
    aria-live="polite"
    aria-atomic="true"
    @pointerenter="hold"
    @pointerleave="start"
    @focusin="hold"
    @focusout="start"
  >
    <span v-if="current" :key="current.id" class="toast">
      {{ current.text }}
      <button v-if="current.undo" type="button" class="toast__undo" @click="undo">Annuler</button>
    </span>
  </div>
</template>

<style scoped lang="scss">
.toast-area {
  position: fixed;
  inset: auto 0 1.125rem;
  z-index: 20;
  display: flex;
  justify-content: center;
  padding: 0 0.75rem;
  pointer-events: none;

  // Above the bottom bar.
  @media (width <= 56.25rem) {
    bottom: 4.875rem;
  }
}

.toast {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  padding: 0.625rem 1rem;
  border-radius: var(--radius-md);
  background: var(--color-nav);
  color: var(--color-on-nav-strong);
  font-weight: 600;
  box-shadow: var(--shadow-raised);
  pointer-events: auto;

  &__undo {
    padding: 0.25rem;
    border: 0;
    background: none;
    color: #a9ccff;
    font: inherit;
    font-weight: 800;
    text-decoration: underline;
    cursor: pointer;

    &:focus-visible {
      outline-color: var(--color-on-nav-strong);
    }
  }
}
</style>
