<script setup lang="ts">
/** Status of a version, in words and in colour. */
import { STATUS_LABELS } from '@/api/cv/cv.api'
import type { VersionStatus } from '@/api/cv/cv.api'

defineProps<{ status: VersionStatus }>()

/** Colour of the badge of each status. */
const BADGES: Record<VersionStatus, string> = {
  draft: '',
  ready: 'badge--primary',
  sent: 'badge--success',
  archived: 'badge--warning',
}
</script>

<template>
  <span :class="['badge', BADGES[status]]">{{ STATUS_LABELS[status] }}</span>
</template>
