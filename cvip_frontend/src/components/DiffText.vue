<script setup lang="ts">
/** A text of the version set against the master CV's: what only the master CV has is added, what only the version has is removed. */
import { computed } from 'vue'
import { diffText } from '@/services/version-diff'

const props = defineProps<{ before: string | null; after: string | null }>()
const result = computed(() => diffText(props.before, props.after))
</script>

<template>
  <ul v-if="result.mode !== 'words'" class="lines">
    <li
      v-for="(segment, i) in result.segments"
      :key="i"
      :class="['lines__row', `lines__row--${segment.kind}`]"
    >
      <span class="lines__sign" aria-hidden="true">{{
        segment.kind === 'added' ? '+' : segment.kind === 'removed' ? '−' : ''
      }}</span>
      <span v-if="segment.kind === 'added'" class="visually-hidden">ajouté : </span>
      <span v-else-if="segment.kind === 'removed'" class="visually-hidden">supprimé : </span>
      <span>{{ segment.text || ' ' }}</span>
    </li>
  </ul>
  <p v-else class="words">
    <template v-for="(segment, i) in result.segments" :key="i">
      <ins v-if="segment.kind === 'added'"
        ><span class="visually-hidden">ajouté : </span>{{ segment.text }}</ins
      >
      <del v-else-if="segment.kind === 'removed'"
        ><span class="visually-hidden">supprimé : </span>{{ segment.text }}</del
      >
      <template v-else>{{ segment.text }}</template>
    </template>
  </p>
</template>

<style scoped lang="scss">
// Dark text on a tint (contrast): the mark is the underline, the strike-through or the sign; the colour only backs it up.
.words {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

ins,
del {
  padding: 0 0.125rem;
  border-radius: 0.125rem;
}

ins {
  background: color-mix(in srgb, var(--color-success) 28%, transparent);
  color: var(--color-text);
  text-decoration: underline;
}

del {
  background: color-mix(in srgb, var(--color-danger) 22%, transparent);
  color: var(--color-text);
  text-decoration: line-through;
}

.lines {
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-wrap: anywhere;

  &__row {
    display: grid;
    grid-template-columns: 1.25rem minmax(0, 1fr);
    column-gap: 0.25rem;
    padding: 0 0.25rem;
    border-radius: 0.125rem;
    color: var(--color-muted);
    white-space: pre-wrap;

    &--added {
      background: color-mix(in srgb, var(--color-success) 28%, transparent);
      color: var(--color-text);
    }

    &--removed {
      background: color-mix(in srgb, var(--color-danger) 22%, transparent);
      color: var(--color-text);
      text-decoration: line-through;
    }
  }

  &__sign {
    font-weight: 700;
    text-align: center;
  }
}

.lines__row .visually-hidden + span {
  grid-column: 2;
}
</style>
