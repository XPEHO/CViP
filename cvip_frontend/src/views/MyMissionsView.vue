<script setup lang="ts">
/** "Mes missions" page of the consultant: the missions they were put on, and which ones they still have to describe. */
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { listMyMissions } from '@/api/missions/missions.api'
import type { OwnMission } from '@/api/missions/missions.api'
import DataTable from '@/components/DataTable.vue'
import DescribedBadge from '@/components/DescribedBadge.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { RouteName } from '@/router/route-name'
import { missionPeriodText } from '@/services/period'
import { countOf } from '@/services/text'

const { status, attempt } = useActionStatus()
/** `null` until the server has answered. */
const missions = ref<OwnMission[] | null>(null)

/** Number of missions, and of those left to describe. */
const summary = computed(() => {
  const list = missions.value ?? []
  const left = list.filter((mission) => !mission.described).length
  const count = countOf(list.length, 'mission', 'missions')
  return left ? `${count}, dont ${left} à compléter` : count
})

onMounted(() =>
  attempt(async () => {
    missions.value = await listMyMissions()
  }),
)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Mes missions</h1>
        <p v-if="missions" class="page-header__subtitle">{{ summary }}</p>
      </div>
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <DataTable v-if="missions?.length" caption="Mes missions">
      <template #head>
        <tr>
          <th scope="col">Mission</th>
          <th scope="col">Rôle</th>
          <th scope="col">Période</th>
          <th scope="col">Statut</th>
          <th scope="col">Description</th>
        </tr>
      </template>
      <tr v-for="mission in missions" :key="mission.id">
        <td>
          <RouterLink :to="{ name: RouteName.MyMission, params: { id: mission.id } }">
            <b>{{ mission.project_name }}</b>
          </RouterLink>
          <span class="entry-detail">{{ mission.client_name }}</span>
        </td>
        <td>{{ mission.role }}</td>
        <td>{{ missionPeriodText(mission) }}</td>
        <td><PeriodBadge :status="mission.status" /></td>
        <td>
          <DescribedBadge :described="mission.described" />
        </td>
      </tr>
    </DataTable>
    <p v-else-if="missions" class="card">
      Aucune mission pour le moment. Votre commercial vous affecte aux projets.
    </p>
  </section>
</template>
