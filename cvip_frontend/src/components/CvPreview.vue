<script setup lang="ts">
/** Isolated preview of a rendered CV (HTML produced by the server, shown in a sandboxed frame). */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { keyboardScrollable } from '@/utils/preview-html'

defineProps<{
  /** HTML page of the CV; nothing is shown while it is `null`. */
  html: string | null
  /** Accessible title of the frame. */
  title: string
}>()

const frame = ref<HTMLIFrameElement | null>(null)
// A sandboxed frame whose document holds the focus matches neither `:focus` nor `:focus-within`
// in Chromium, and gets no `focus` event: the page only sees its own window lose the focus.
const focused = ref(false)

/** Whether the focus is now inside the frame. */
function syncFocus(): void {
  focused.value = frame.value !== null && document.activeElement === frame.value
}
/** The window blurs before `activeElement` points at the frame: read it once the move is done. */
function onWindowBlur(): void {
  setTimeout(syncFocus)
}
onMounted(() => {
  window.addEventListener('blur', onWindowBlur)
  document.addEventListener('focusin', syncFocus)
})
onBeforeUnmount(() => {
  window.removeEventListener('blur', onWindowBlur)
  document.removeEventListener('focusin', syncFocus)
})
</script>

<template>
  <!-- sandbox without scripts: the rendered CV cannot act on the application. -->
  <iframe
    v-if="html"
    ref="frame"
    class="cv-preview"
    :class="{ 'cv-preview--focused': focused }"
    :title="title"
    :srcdoc="keyboardScrollable(html)"
    sandbox=""
  />
</template>

<style scoped lang="scss">
.cv-preview {
  width: 100%;
  min-height: 70rem;
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  background: var(--color-surface);

  &--focused {
    outline: 3px solid var(--color-primary);
    outline-offset: 2px;
  }
}
</style>
