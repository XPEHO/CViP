<script setup lang="ts">
/** Modal dialog that asks to confirm a choice; the safe choice (cancel) has the focus and Escape cancels. */
import { nextTick, ref, useId, watch } from 'vue'

const props = defineProps<{
  /** Whether the dialog is shown. */
  open: boolean
  title: string
  confirmLabel: string
  cancelLabel: string
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const cancelButton = ref<HTMLButtonElement | null>(null)
const titleId = useId()

/** Shows the dialog as modal (the rest of the page becomes inert) with the focus on cancel, or closes it. */
async function sync(open: boolean): Promise<void> {
  const element = dialog.value
  if (!element) return
  if (open && !element.open) element.showModal()
  else if (!open && element.open) element.close()
  if (!open) return
  await nextTick()
  cancelButton.value?.focus()
}

watch(() => props.open, sync, { flush: 'post' })
</script>

<template>
  <dialog ref="dialog" class="confirm" :aria-labelledby="titleId" @cancel.prevent="emit('cancel')">
    <h2 :id="titleId">{{ title }}</h2>
    <div class="confirm__body"><slot /></div>
    <div class="confirm__actions">
      <button ref="cancelButton" type="button" class="btn" @click="emit('cancel')">
        {{ cancelLabel }}
      </button>
      <button type="button" class="btn btn--danger" @click="emit('confirm')">
        {{ confirmLabel }}
      </button>
    </div>
  </dialog>
</template>

<style scoped lang="scss">
.confirm {
  max-width: min(28rem, calc(100vw - 2rem));
  padding: 1.5rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: inherit;

  &::backdrop {
    background: var(--color-backdrop);
  }

  h2 {
    margin: 0 0 0.75rem;
    font-size: 1.25rem;
  }

  &__body {
    margin: 0 0 1.25rem;
  }

  :slotted(p) {
    margin: 0 0 0.75rem;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }
}
</style>
