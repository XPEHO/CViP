<script setup lang="ts">
/** Filled fields of an added or removed item, one per line, a text keeping its own lines. */
import type { DiffEntry } from '@/api/cv/cv.api'
import { DIFF_FIELD_LABELS } from '@/services/version-diff'

defineProps<{ details: NonNullable<DiffEntry['details']> }>()
</script>

<template>
  <ul class="details">
    <li v-for="detail in details" :key="detail.field">
      <span class="details__field">{{ DIFF_FIELD_LABELS[detail.field] ?? detail.field }}</span>
      <span class="details__value">{{ detail.value }}</span>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.details {
  display: grid;
  flex: 1 0 100%;
  gap: 0.375rem;
  margin: 0.25rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;

  &__field {
    display: block;
    color: var(--color-muted);
    font-weight: 700;
  }

  &__value {
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
}
</style>
