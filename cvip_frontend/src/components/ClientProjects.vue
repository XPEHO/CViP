<script setup lang="ts">
/** Projects of a client on its sheet: name, period, state and consultants, with the link to create one. */
import { RouterLink } from 'vue-router'
import type { ProjectPage } from '@/api/projects/projects.api'
import PeriodBadge from '@/components/PeriodBadge.vue'
import { RouteName } from '@/router/route-name'
import { periodText } from '@/services/period'
import { countOf } from '@/services/text'

defineProps<{
  clientId: string
  page: ProjectPage
  /** No project can be created (archived client). */
  readonly: boolean
}>()
</script>

<template>
  <section class="card projects" aria-labelledby="client-projects-title">
    <div class="projects__head">
      <h2 id="client-projects-title">Projets chez ce client</h2>
      <RouterLink
        v-if="!readonly"
        class="btn btn--small"
        :to="{ name: RouteName.Projects, query: { client: clientId, nouveau: '1' } }"
      >
        Créer un projet
      </RouterLink>
    </div>
    <ul v-if="page.items.length">
      <li v-for="project in page.items" :key="project.id">
        <div>
          <RouterLink :to="{ name: RouteName.Project, params: { id: project.id } }">
            {{ project.name }}
          </RouterLink>
          <span class="entry-detail">
            {{ periodText(project.start_on, project.end_on) }} ·
            {{ countOf(project.consultant_count, 'consultant', 'consultants') }}
          </span>
        </div>
        <PeriodBadge :status="project.status" />
      </li>
    </ul>
    <p v-else>Aucun projet.</p>
    <RouterLink
      v-if="page.total > page.items.length"
      :to="{ name: RouteName.Projects, query: { client: clientId } }"
    >
      Voir les {{ page.total }} projets
    </RouterLink>
  </section>
</template>

<style scoped lang="scss">
.projects {
  margin-top: 1rem;

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
    }
  }

  ul {
    margin: 0.5rem 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.625rem 0;
    border-bottom: 1px solid var(--color-border-soft);

    &:last-child {
      border-bottom: 0;
    }

    a {
      font-weight: 700;
    }
  }
}
</style>
