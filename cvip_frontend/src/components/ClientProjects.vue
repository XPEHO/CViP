<script setup lang="ts">
/** Projects of a client on its sheet: name, state, consultants and dates, with the button that creates one. */
import { FilePlus } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import type { ProjectPage } from '@/api/projects/projects.api'
import PeriodBadge from '@/components/PeriodBadge.vue'
import { RouteName } from '@/router/route-name'
import { rangeText } from '@/services/period'

defineProps<{
  clientId: string
  page: ProjectPage
  /** No project can be created (archived client). */
  readonly: boolean
}>()
defineEmits<{ create: [] }>()
</script>

<template>
  <ul v-if="page.items.length" class="projects">
    <li v-for="project in page.items" :key="project.id" class="item-box">
      <div class="head">
        <RouterLink class="name" :to="{ name: RouteName.Project, params: { id: project.id } }">{{
          project.name
        }}</RouterLink>
        <PeriodBadge :status="project.status" />
      </div>
      <p v-if="project.consultants.length" class="team">
        <span v-for="consultant in project.consultants" :key="consultant.id" class="member">
          <RouterLink
            class="discreet"
            :to="{ name: RouteName.ConsultantVersions, params: { id: consultant.id } }"
            >{{ consultant.name }}</RouterLink
          >
        </span>
      </p>
      <p v-else class="team">Personne pour l’instant</p>
      <span class="entry-detail">{{ rangeText(project.start_on, project.end_on) }}</span>
    </li>
  </ul>
  <div v-else class="empty none">
    Aucun projet.
    <button v-if="!readonly" type="button" class="btn" @click="$emit('create')">
      <FilePlus aria-hidden="true" :size="16" />Créer un projet
    </button>
  </div>
  <RouterLink
    v-if="page.total > page.items.length"
    class="all"
    :to="{ name: RouteName.Projects, query: { client: clientId } }"
  >
    Voir les {{ page.total }} projets
  </RouterLink>
</template>

<style scoped lang="scss">
.projects {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  gap: 0.5rem;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.name {
  font-weight: 700;
}

.team {
  margin: 0;
}

.member:not(:last-child)::after {
  content: ', ';
}

.discreet {
  color: inherit;
}

.none {
  display: grid;
  justify-items: center;
  gap: 0.75rem;
}

.all {
  display: inline-block;
  margin-top: 0.75rem;
}
</style>
