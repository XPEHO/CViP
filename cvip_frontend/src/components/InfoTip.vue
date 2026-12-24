<script setup lang="ts">
/** Label of a field with its help behind an « i », shown on hover, on focus and by a touch. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Info } from '@lucide/vue'

defineProps<{
  /** Identifier of the help, for the field it describes. */
  id: string
  /** Name of the button, such as « Aide : ville ». */
  label: string
  text: string
}>()

// Apart: the mouse leaving must not close a help the keyboard opened, nor a click on its text the one being read.
const hovered = ref(false)
const focused = ref(false)
const open = computed(() => hovered.value || focused.value)

/** Follows a mouse only: a finger does not leave what it touched, the focus alone then closes the help. */
function hover(event: PointerEvent): void {
  if (event.pointerType === 'mouse') hovered.value = true
}

/** Closes the help, without moving the pointer or the focus. */
function dismiss(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  hovered.value = false
  focused.value = false
}
watch(open, (shown) => {
  if (shown) document.addEventListener('keydown', dismiss)
  else document.removeEventListener('keydown', dismiss)
})
onBeforeUnmount(() => document.removeEventListener('keydown', dismiss))

/** Gives the focus on a click too, which Safari does not: a touch elsewhere then closes the help. */
function focus(event: MouseEvent): void {
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
  // Already focused, after Escape, the button says nothing more.
  focused.value = true
}
</script>

<template>
  <div class="tip">
    <slot />
    <span class="tip__zone" @pointerenter="hover" @pointerleave="hovered = false">
      <button
        type="button"
        class="tip__button"
        :aria-label="label"
        :aria-describedby="id"
        @click="focus"
        @focus="focused = true"
        @blur="focused = false"
      >
        <Info :size="16" aria-hidden="true" />
      </button>
      <span :id="id" role="tooltip" class="tip__text" :class="{ 'tip__text--open': open }">
        {{ text }}
      </span>
    </span>
  </div>
</template>

<style scoped lang="scss">
// The help is placed against the row: it stays under the field, whatever the length of the label.
.tip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.25rem;

  &__button {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 1.5rem;
    height: 1.5rem;
    // As tall as the line of its label: fields side by side stay level.
    margin-block: -0.1875rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--color-muted);
    cursor: pointer;
  }

  &__text {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 2;
    max-width: 18rem;
    padding: 0.5rem 0.625rem;
    border-radius: var(--radius-sm);
    background: var(--color-text);
    color: var(--color-surface);
    font-size: 0.8125rem;
    font-weight: 400;

    &--open {
      display: block;
    }
  }
}
</style>
