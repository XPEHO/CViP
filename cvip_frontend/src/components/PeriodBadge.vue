<script setup lang="ts">
/** Badge of the state of a project or a mission: to come, in progress or ended. */
import type { PeriodStatus } from '@/api/projects/projects.api'
import { PERIOD_STATUS_LABELS } from '@/services/period'

defineProps<{ status: PeriodStatus }>()
</script>

<template>
  <span class="badge" :class="{ 'badge--success': status === 'ongoing' }">
    {{ PERIOD_STATUS_LABELS[status] }}
  </span>
</template>
