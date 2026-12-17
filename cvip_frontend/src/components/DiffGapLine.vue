<script setup lang="ts">
/** Line under an item of the version: how the master CV differs for it, as a tag and, when modified, its changes. */
import type { DiffEntry } from '@/api/cv/cv.api'
import DiffChanges from '@/components/DiffChanges.vue'
import DiffTag from '@/components/DiffTag.vue'

defineProps<{ entry: DiffEntry }>()
</script>

<template>
  <div class="line">
    <DiffTag :kind="entry.kind" />
    <DiffChanges v-if="entry.changes?.length" :changes="entry.changes" />
  </div>
</template>

<style scoped lang="scss">
.line {
  display: flex;
  flex: 1 0 100%;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  align-items: center;
  padding-bottom: 0.375rem;
}
</style>
