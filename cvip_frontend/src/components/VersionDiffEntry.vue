<script setup lang="ts">
/** One item that differs from the master CV, in a box tinted by its kind: its tag, its name and, when modified, each value. */
import type { DiffEntry, DiffSectionId } from '@/api/cv/cv.api'
import DiffChanges from '@/components/DiffChanges.vue'
import DiffDetails from '@/components/DiffDetails.vue'
import DiffTag from '@/components/DiffTag.vue'
import { entryLabel } from '@/services/version-diff'

defineProps<{ section: DiffSectionId; entry: DiffEntry }>()
</script>

<template>
  <div :class="['entry', 'gap-box', `gap-box--${entry.kind}`]">
    <strong v-if="entryLabel(section, entry.name)" class="entry__name">{{
      entryLabel(section, entry.name)
    }}</strong>
    <DiffTag :kind="entry.kind" />
    <DiffChanges v-if="entry.changes?.length" :changes="entry.changes" />
    <DiffDetails v-if="entry.details?.length" :details="entry.details" />
  </div>
</template>

<style scoped lang="scss">
.entry {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  align-items: center;

  &__name {
    flex: 1 1 8rem;
  }
}
</style>
