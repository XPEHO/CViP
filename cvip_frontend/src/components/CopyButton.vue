<script setup lang="ts">
/** Button that copies a text and says so itself for a moment; a refusal of the browser is written beside it. */
import { onBeforeUnmount, ref } from 'vue'
import { Check, Copy } from '@lucide/vue'

const props = defineProps<{
  text: string
  /** Words of the button. */
  label: string
  /** Whose text it is, to tell apart buttons with the same words. */
  owner: string
}>()

/** Time the button says that the text is copied, in milliseconds. */
const SHOWN_FOR = 2500
const result = ref<'copied' | 'refused' | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

/** Copies the text and shows the result. */
async function copy(): Promise<void> {
  clearTimeout(timer)
  try {
    await navigator.clipboard.writeText(props.text)
    result.value = 'copied'
    timer = setTimeout(() => (result.value = null), SHOWN_FOR)
  } catch {
    result.value = 'refused'
  }
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <button
    type="button"
    class="btn copy"
    :class="{ 'copy--done': result === 'copied' }"
    :aria-label="`${result === 'copied' ? 'Copié : ' : ''}${label} de ${owner}`"
    @click="copy"
  >
    <!-- Both texts share one cell: the button keeps its width. -->
    <span class="copy__text" :class="{ 'copy__text--off': result === 'copied' }"
      ><Copy aria-hidden="true" :size="16" />{{ label }}</span
    >
    <span class="copy__text" :class="{ 'copy__text--off': result !== 'copied' }"
      ><Check aria-hidden="true" :size="16" />Copié</span
    >
  </button>
  <output :class="result === 'refused' ? 'copy-refused' : 'visually-hidden'">{{
    result === 'copied'
      ? 'Copié'
      : result === 'refused'
        ? 'Copie refusée par le navigateur : sélectionnez le texte.'
        : ''
  }}</output>
</template>

<style scoped lang="scss">
.copy {
  display: inline-grid;

  &__text {
    display: inline-flex;
    grid-area: 1 / 1;
    gap: 0.5rem;
    align-items: center;
    justify-content: center;

    &--off {
      visibility: hidden;
    }
  }

  &--done {
    border-color: var(--color-success);
    color: var(--color-success);
  }
}

.copy-refused {
  flex-basis: 100%;
  color: var(--color-danger);
}
</style>
