<script setup lang="ts">
/** Running mission a consultant added to their CV, and the two answers of the commercial. */
import { BriefcaseBusiness, CircleX, Plus } from '@lucide/vue'
import type { DeclaredMission } from '@/api/missions/missions.api'
import WaitingCard from '@/components/WaitingCard.vue'
import { formatMonth } from '@/utils/date'

defineProps<{ mission: DeclaredMission }>()
const emit = defineEmits<{ create: []; dismiss: [] }>()
</script>

<template>
  <WaitingCard>
    <template #icon><BriefcaseBusiness :size="20" /></template>
    <strong>
      {{ mission.consultant_name }} a ajouté une mission en cours chez {{ mission.client_name }}
    </strong>
    <p>
      {{ mission.role }}, depuis {{ formatMonth(mission.start_on) }}. Elle est sur son CV, mais pas
      dans Missions.
    </p>
    <template #actions>
      <button
        type="button"
        class="btn btn--primary"
        :aria-label="`Créer la mission de ${mission.consultant_name} chez ${mission.client_name}`"
        @click="emit('create')"
      >
        <Plus aria-hidden="true" :size="16" />Créer la mission
      </button>
      <button
        type="button"
        class="btn"
        :aria-label="`Ignorer la mission de ${mission.consultant_name} chez ${mission.client_name}`"
        @click="emit('dismiss')"
      >
        <CircleX aria-hidden="true" :size="16" />Ignorer
      </button>
    </template>
  </WaitingCard>
</template>
