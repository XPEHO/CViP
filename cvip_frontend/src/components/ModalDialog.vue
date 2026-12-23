<script setup lang="ts">
/** Window over the page (centred, wide, or a panel on the right side) with a title, a close button, its content and its buttons. */
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { X } from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    /** Whether the window is shown. */
    open: boolean
    title: string
    layout?: 'center' | 'wide' | 'side'
  }>(),
  { layout: 'center' },
)
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()
/** Element that gets the focus back when the window closes. */
let opener: HTMLElement | null = null
/** Last button or link clicked, which WebKit does not give the focus to. */
let clicked: HTMLElement | null = null

/** Remembers what was clicked last, in case it opens the window. */
function onClick(event: Event): void {
  clicked = (event.target as Element).closest?.<HTMLElement>('button, a') ?? null
}

/** Shows the window as modal (the page behind becomes inert), on the element marked `data-autofocus` or its first field, or closes it. */
async function sync(open: boolean): Promise<void> {
  const element = dialog.value
  if (!element) return
  if (open && !element.open) {
    const active = document.activeElement as HTMLElement | null
    // WebKit gives the focus to what surrounds the clicked button, or to nothing.
    opener = active === document.body || active?.contains(clicked) ? clicked : active
    element.showModal()
    await nextTick()
    // Of a group of radio buttons, the keyboard reaches the chosen one only.
    const target =
      element.querySelector<HTMLElement>('[data-autofocus]') ??
      element.querySelector<HTMLElement>(
        '.dialog__body :is(input:not([type=radio]), input:checked, select, textarea):not(:disabled)',
      )
    target?.focus()
  } else if (!open && element.open) {
    // The page may already have moved the focus where it matters: then it stays there.
    const held =
      element.contains(document.activeElement) || document.activeElement === document.body
    element.close()
    // What opened the window may be gone, with the access it cut: the focus then goes to the page.
    if (held) (opener?.isConnected ? opener : document.getElementById('contenu'))?.focus()
    opener = null
  }
}

/** Tells the page about a window the browser closed by itself: a repeated Escape may skip `cancel`. */
function onNativeClose(): void {
  // The event comes late: the window may have been opened again since.
  if (props.open && !dialog.value?.open) emit('close')
}

watch(() => props.open, sync, { flush: 'post' })
onMounted(() => {
  document.addEventListener('click', onClick, true)
  void sync(props.open)
})
onBeforeUnmount(() => document.removeEventListener('click', onClick, true))
</script>

<template>
  <dialog
    ref="dialog"
    :class="['dialog', `dialog--${layout}`]"
    :aria-labelledby="titleId"
    @cancel.prevent="emit('close')"
    @close="onNativeClose"
  >
    <div class="dialog__head">
      <h2 :id="titleId">{{ title }}</h2>
      <button
        type="button"
        class="btn btn--icon"
        aria-label="Fermer"
        title="Fermer"
        @click="emit('close')"
      >
        <X aria-hidden="true" :size="18" />
      </button>
    </div>
    <div class="dialog__body"><slot /></div>
    <div v-if="$slots.actions" class="dialog__actions"><slot name="actions" /></div>
  </dialog>
</template>

<style scoped lang="scss">
.dialog {
  width: min(37.5rem, calc(100vw - 2rem));
  max-width: none;
  max-height: calc(100dvh - 2rem);
  padding: 1.5rem 1.625rem;
  border: 0;
  border-radius: 0.875rem;
  background: var(--color-surface);
  color: inherit;
  box-shadow: var(--shadow-dialog);

  &::backdrop {
    background: var(--color-backdrop);
  }

  // `display` only when open: the browser's own rule hides a closed dialog.
  &[open] {
    display: grid;
    gap: 1rem;
    align-content: start;
    animation: dialog-rise 0.18s;
  }

  &--wide {
    width: min(58.75rem, calc(100vw - 2rem));
  }

  &--side {
    width: min(26.25rem, 100vw);
    height: 100dvh;
    max-height: none;
    margin: 0 0 0 auto;
    border-radius: 0;

    &[open] {
      animation-name: dialog-slide;
    }
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;

    h2 {
      margin: 0;
      font-size: 1.3125rem;
    }
  }

  &__body {
    min-width: 0;

    > :deep(p) {
      margin: 0 0 0.75rem;

      &:last-child {
        margin-bottom: 0;
      }
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.625rem;
    padding-top: 0.25rem;
  }

  @media (width <= 40rem) {
    padding: 1.25rem 1.125rem;
  }
}

@keyframes dialog-rise {
  from {
    transform: translateY(0.625rem);
  }
}

@keyframes dialog-slide {
  from {
    transform: translateX(2.5rem);
  }
}
</style>
