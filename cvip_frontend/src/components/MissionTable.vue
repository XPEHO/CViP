<script setup lang="ts">
/** Missions of a project: consultant, role, months, share of time, whether it is described, and their menu. */
import { CircleMinus, Pencil, Flag } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import type { Mission } from '@/api/missions/missions.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import DataTable from '@/components/DataTable.vue'
import DescribedBadge from '@/components/DescribedBadge.vue'
import PersonAvatar from '@/components/PersonAvatar.vue'
import { RouteName } from '@/router/route-name'
import { missionMonthsText } from '@/services/period'

defineProps<{ missions: Mission[] }>()
const emit = defineEmits<{
  edit: [mission: Mission]
  end: [mission: Mission]
  remove: [mission: Mission]
}>()

/** Actions of a mission; one that has ended is not ended again. */
const actionsOf = (mission: Mission): MenuAction[] => [
  { label: 'Modifier la mission', icon: Pencil, run: () => emit('edit', mission) },
  ...(mission.actual_end_on
    ? []
    : [{ label: 'Terminer la mission', icon: Flag, run: () => emit('end', mission) }]),
  {
    label: 'Retirer du projet',
    icon: CircleMinus,
    danger: true,
    run: () => emit('remove', mission),
  },
]
</script>

<template>
  <DataTable caption="Consultants du projet">
    <template #head>
      <tr>
        <th scope="col">Consultant</th>
        <th scope="col">Rôle</th>
        <th scope="col">Période</th>
        <th scope="col">Occupation</th>
        <th scope="col">Description</th>
        <th scope="col"><span class="visually-hidden">Actions</span></th>
      </tr>
    </template>
    <tr v-for="mission in missions" :key="mission.id">
      <td>
        <span class="person">
          <PersonAvatar :name="mission.consultant_name" size="small" />
          <span>
            <RouterLink
              class="name"
              :to="{ name: RouteName.ConsultantVersions, params: { id: mission.consultant_id } }"
              >{{ mission.consultant_name }}</RouterLink
            >
            <span class="entry-detail">{{ mission.consultant_job_title }}</span>
          </span>
        </span>
      </td>
      <td>{{ mission.role }}</td>
      <td>{{ missionMonthsText(mission) }}</td>
      <td>{{ mission.occupancy }} %</td>
      <td><DescribedBadge :described="mission.described" /></td>
      <td>
        <ActionMenu
          :label="`Actions sur ${mission.consultant_name}`"
          :actions="actionsOf(mission)"
        />
      </td>
    </tr>
  </DataTable>
</template>

<style scoped lang="scss">
.person {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.name {
  font-weight: 700;
}
</style>
