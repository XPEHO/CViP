<script setup lang="ts">
/** Kind of a difference with the master CV as a word and a sign, never a colour alone. */
import type { DiffKind } from '@/api/cv/cv.api'
import { DIFF_KIND_LABELS, DIFF_KIND_MARKS } from '@/services/version-diff'

defineProps<{ kind: DiffKind }>()
</script>

<template>
  <span :class="['tag', `tag--${kind}`]">
    <span aria-hidden="true">{{ DIFF_KIND_MARKS[kind] }}</span>
    {{ DIFF_KIND_LABELS[kind] }}
  </span>
</template>

<style scoped lang="scss">
.tag {
  display: inline-block;
  padding: 0.0625rem 0.5rem;
  border: 1px solid currentcolor;
  border-radius: var(--radius-sm);
  font-size: 0.8125rem;
  font-weight: 700;

  &--added {
    color: var(--color-success);
  }

  &--modified {
    color: var(--color-warning);
  }

  &--removed {
    color: var(--color-danger);
  }
}
</style>
