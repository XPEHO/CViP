<script setup lang="ts">
/** Button that loads a CV rendering and shows it in a modal dialog over the whole screen, in one click. */
import { X } from '@lucide/vue'
import { nextTick, ref, type Component } from 'vue'
import { keyboardScrollable } from '@/utils/preview-html'

const props = withDefaults(
  defineProps<{
    /** Text of the button. */
    label: string
    /** Variant of the button, added to the plain one. */
    buttonClass?: string
    /** Accessible name of the button, when several on the page say the same; it starts with `label`. */
    accessibleName?: string
    /** Sign drawn before the text. */
    icon?: Component
    /** Accessible name of the dialog and of its frame. */
    title: string
    /** HTML page of the CV, or `null` when it could not be loaded (the page shows why). */
    load: () => Promise<string | null>
  }>(),
  { icon: undefined, buttonClass: undefined, accessibleName: undefined },
)

const button = ref<HTMLButtonElement | null>(null)
const dialog = ref<HTMLDialogElement | null>(null)
// The frame exists only while the dialog is open: the CV is not laid out for nothing.
const html = ref<string | null>(null)

/** Loads the rendering, then opens the dialog. */
async function open(): Promise<void> {
  const page = await props.load()
  if (page === null) return
  html.value = page
  await nextTick()
  dialog.value?.showModal()
}
/** Closes the dialog and gives the focus back to the button (WebKit does not focus a clicked button). */
function close(): void {
  if (html.value === null) return
  dialog.value?.close()
  html.value = null
  button.value?.focus()
}
</script>

<template>
  <button
    ref="button"
    :class="['btn', buttonClass]"
    type="button"
    :aria-label="accessibleName"
    @click="open"
  >
    <component :is="icon" v-if="icon" aria-hidden="true" :size="16" />{{ label }}
  </button>
  <!-- Escape closes a modal dialog natively; `close` keeps the state in step. -->
  <dialog ref="dialog" class="cv-dialog" :aria-label="title" @close="close">
    <button type="button" class="btn btn--small" @click="close">
      <X aria-hidden="true" :size="16" />Fermer l’aperçu
    </button>
    <!-- sandbox without scripts: the rendered CV cannot act on the application. -->
    <iframe
      v-if="html !== null"
      class="cv-dialog__frame"
      :title="title"
      :srcdoc="keyboardScrollable(html)"
      sandbox=""
    />
  </dialog>
</template>

<style scoped lang="scss">
// The whole screen but a margin, so the page behind stays perceptible as a backdrop.
.cv-dialog {
  width: calc(100vw - 2rem);
  max-width: none;
  height: calc(100vh - 2rem);
  max-height: none;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: inherit;

  // `display` only when open: the browser's own rule hides a closed dialog.
  &[open] {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 0.75rem;
  }

  > .btn {
    justify-self: end;
  }

  &::backdrop {
    background: var(--color-backdrop);
  }
}

.cv-dialog__frame {
  width: 100%;
  height: 100%;
  border: 0;
  border-radius: 0.5rem;
}
</style>
