<script setup lang="ts">
/** Access request waiting for a decision: who asks, for which version, who shared it, and the two answers. */
import { computed } from 'vue'
import { UserCheck, UserPlus, CircleX } from '@lucide/vue'
import type { AccessRequest } from '@/api/shares/shares.api'
import WaitingCard from '@/components/WaitingCard.vue'
import { fullName } from '@/services/person'
import { formatDay } from '@/utils/date'

const props = defineProps<{ request: AccessRequest }>()
const emit = defineEmits<{ accept: []; refuse: [] }>()

const origin = computed(() => {
  const { asked_from, shared_by } = props.request
  const from = `Demande faite depuis le lien de ${asked_from}`
  return shared_by ? `${from}, partagé par ${shared_by}.` : `${from}.`
})
</script>

<template>
  <WaitingCard>
    <template #icon><UserPlus :size="20" /></template>
    <strong>{{ request.name }} demande un accès</strong>
    <p>
      {{ request.company }}, « {{ request.version.name }} » de {{ fullName(request.consultant) }},
      {{ formatDay(request.created_at) }}
    </p>
    <p class="hint">{{ origin }}</p>
    <template #actions>
      <button
        type="button"
        class="btn btn--primary"
        :aria-label="`Donner l’accès à ${request.name}`"
        @click="emit('accept')"
      >
        <UserCheck aria-hidden="true" :size="16" />Donner l’accès
      </button>
      <button
        type="button"
        class="btn"
        :aria-label="`Refuser la demande de ${request.name}`"
        @click="emit('refuse')"
      >
        <CircleX aria-hidden="true" :size="16" />Refuser
      </button>
    </template>
  </WaitingCard>
</template>
