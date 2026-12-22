<script setup lang="ts">
/** Missions of a project: consultant, role, share of time, period, whether it is described, and the actions. */
import type { Mission } from '@/api/missions/missions.api'
import DataTable from '@/components/DataTable.vue'
import DescribedBadge from '@/components/DescribedBadge.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import { missionPeriodText } from '@/services/period'

defineProps<{ missions: Mission[] }>()
const emit = defineEmits<{ edit: [mission: Mission]; remove: [mission: Mission] }>()
</script>

<template>
  <DataTable caption="Consultants sur le projet">
    <template #head>
      <tr>
        <th scope="col">Consultant</th>
        <th scope="col">Occupation</th>
        <th scope="col">Période</th>
        <th scope="col">Mission décrite</th>
        <th scope="col">Actions</th>
      </tr>
    </template>
    <tr v-for="mission in missions" :key="mission.id">
      <td>
        <b>{{ mission.consultant_name }}</b>
        <span class="entry-detail">{{ mission.role }}</span>
      </td>
      <td>{{ mission.occupancy }} %</td>
      <td>
        {{ missionPeriodText(mission) }}
        <PeriodBadge :status="mission.status" />
      </td>
      <td>
        <DescribedBadge :described="mission.described" />
      </td>
      <td>
        <div class="actions">
          <button
            class="btn btn--small"
            type="button"
            :aria-label="`Modifier la mission de ${mission.consultant_name}`"
            @click="emit('edit', mission)"
          >
            Modifier
          </button>
          <button
            class="btn btn--small btn--danger"
            type="button"
            :aria-label="`Supprimer la mission de ${mission.consultant_name}`"
            @click="emit('remove', mission)"
          >
            Supprimer
          </button>
        </div>
      </td>
    </tr>
  </DataTable>
</template>
