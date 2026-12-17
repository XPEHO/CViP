<script setup lang="ts">
/** Fields that differ between a version and the master CV: each field named, then its text compared word by word or line by line. */
import type { DiffEntry } from '@/api/cv/cv.api'
import DiffText from '@/components/DiffText.vue'
import { DIFF_FIELD_LABELS } from '@/services/version-diff'

defineProps<{ changes: NonNullable<DiffEntry['changes']> }>()
</script>

<template>
  <ul class="changes">
    <li v-for="change in changes" :key="change.field" class="changes__item">
      <span class="changes__field">{{ DIFF_FIELD_LABELS[change.field] ?? change.field }}</span>
      <DiffText :before="change.before" :after="change.after" />
    </li>
  </ul>
</template>

<style scoped lang="scss">
.changes {
  display: grid;
  flex: 1 0 100%;
  gap: 0.5rem;
  margin: 0.25rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;

  &__field {
    display: block;
    color: var(--color-muted);
    font-weight: 700;
  }
}
</style>
