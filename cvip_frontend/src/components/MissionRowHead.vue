<script setup lang="ts">
/** Head of a row of the missions: the consultant, or the client then its consultant. */
import type { RouteLocationRaw } from 'vue-router'
import PersonAvatar from '@/components/PersonAvatar.vue'
import type { TimelineRow } from '@/services/mission-timeline'

defineProps<{
  row: TimelineRow
  /** Sheet of the consultant. */
  to: RouteLocationRaw
}>()
</script>

<template>
  <div v-if="row.client">
    {{ row.client }}
    <RouterLink class="entry-detail" :to="to">{{ row.consultant }}</RouterLink>
  </div>
  <div v-else class="person">
    <PersonAvatar :name="row.consultant" size="small" />
    <div>
      <RouterLink :to="to">{{ row.consultant }}</RouterLink>
      <span v-if="row.jobTitle" class="entry-detail">{{ row.jobTitle }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.person {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.entry-detail {
  font-weight: 400;
}

@media (width <= 48rem) {
  .person > .avatar {
    display: none;
  }
}
</style>
