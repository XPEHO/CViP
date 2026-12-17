<script setup lang="ts">
/** Differences with the master CV of the sections a row of the editor stands for, each item in its tinted box. */
import type { DiffSection } from '@/api/cv/cv.api'
import VersionDiffEntry from '@/components/VersionDiffEntry.vue'
import { DIFF_SECTION_LABELS } from '@/services/version-diff'

defineProps<{ gaps: DiffSection[]; labelled: boolean }>()
</script>

<template>
  <div class="groups">
    <div v-for="{ section, entries } in gaps" :key="section">
      <p v-if="labelled" class="groups__label">{{ DIFF_SECTION_LABELS[section] }}</p>
      <ul class="groups__entries">
        <VersionDiffEntry
          v-for="(entry, i) in entries"
          :key="`${entry.name}-${i}`"
          :section="section"
          :entry="entry"
        />
      </ul>
    </div>
  </div>
</template>

<style scoped lang="scss">
.groups {
  flex: 1 0 100%;

  &__label {
    margin: 0.25rem 0 0;
    color: var(--color-muted);
    font-size: 0.8125rem;
    font-weight: 700;
  }

  &__entries {
    margin: 0;
    padding: 0;
    list-style: none;
  }
}
</style>
