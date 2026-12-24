<script setup lang="ts">
/** Projects of every client, searched and filtered as one types: the second view of « Clients et projets ». */
import { ChevronDown } from '@lucide/vue'
import { onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { listAllClients } from '@/api/clients/clients.api'
import type { ClientSummary } from '@/api/clients/clients.api'
import { listProjects, listProjectSkills } from '@/api/projects/projects.api'
import type { PeriodStatus, ProjectFilters, SkillOption } from '@/api/projects/projects.api'
import DataTable from '@/components/DataTable.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { usePagedList } from '@/composables/usePagedList'
import { RouteName } from '@/router/route-name'
import { PERIOD_STATUS_LABELS, rangeText } from '@/services/period'

const route = useRoute()
const { status, pending, attempt } = useActionStatus()

/** Client the view was opened for, from its sheet. */
const askedClient = typeof route.query.client === 'string' ? route.query.client : ''

const clients = ref<ClientSummary[]>([])
const skills = ref<SkillOption[]>([])
const loaded = ref(false)
const filters = reactive({
  q: '',
  client_id: askedClient,
  skill_id: '',
  status: '' as PeriodStatus | '',
  mine: false,
})

/** Filters the user has set; the others are left out of the request. */
function activeFilters(): ProjectFilters {
  const active: ProjectFilters = {}
  if (filters.q.trim()) active.q = filters.q.trim()
  if (filters.client_id) active.client_id = filters.client_id
  if (filters.skill_id) active.skill_id = filters.skill_id
  if (filters.status) active.status = filters.status
  if (filters.mine) active.mine = true
  return active
}

const {
  items: projects,
  hasMore,
  table,
  load,
  search,
  loadMore,
} = usePagedList(listProjects, activeFilters, attempt, 'tbody a.name')

onMounted(async () => {
  loaded.value = await attempt(async () => {
    // Each part shows as soon as it arrives: the list does not wait for the choices of the filters.
    await Promise.all([
      load(),
      listProjectSkills().then((options) => (skills.value = options)),
      listAllClients().then((all) => (clients.value = all)),
    ])
  })
})
</script>

<template>
  <form class="filters" role="search" aria-label="Filtrer les projets" @submit.prevent="search">
    <label for="project-q" class="visually-hidden">Projet ou client</label>
    <input
      id="project-q"
      v-model="filters.q"
      type="search"
      placeholder="Projet ou client"
      @input="search"
    />
    <select v-model="filters.client_id" aria-label="Client" @change="search">
      <option value="">Tous les clients</option>
      <option v-for="client in clients" :key="client.id" :value="client.id">
        {{ client.name }}
      </option>
    </select>
    <select v-model="filters.skill_id" aria-label="Technologie" @change="search">
      <option value="">Toutes les technologies</option>
      <option v-for="skill in skills" :key="skill.id" :value="skill.id">{{ skill.name }}</option>
    </select>
    <select v-model="filters.status" aria-label="État" @change="search">
      <option value="">Tous les états</option>
      <option v-for="(label, value) in PERIOD_STATUS_LABELS" :key="value" :value="value">
        {{ label }}
      </option>
    </select>
    <label class="check">
      <input v-model="filters.mine" type="checkbox" @change="search" />
      Mes projets uniquement
    </label>
  </form>

  <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

  <p v-if="loaded && !projects.length" class="card empty">
    Aucun résultat. Élargissez la recherche.
  </p>
  <div v-show="projects.length" ref="table">
    <DataTable caption="Projets">
      <template #head>
        <tr>
          <th scope="col">Projet</th>
          <th scope="col">Technologies</th>
          <th scope="col">Dates</th>
          <th scope="col">Consultants</th>
          <th scope="col">État</th>
        </tr>
      </template>
      <tr v-for="project in projects" :key="project.id">
        <td>
          <RouterLink class="name" :to="{ name: RouteName.Project, params: { id: project.id } }">
            {{ project.name }}
          </RouterLink>
          <span class="entry-detail">
            <RouterLink
              class="client"
              :to="{ name: RouteName.Client, params: { id: project.client_id } }"
              >{{ project.client_name }}</RouterLink
            >
          </span>
        </td>
        <td>{{ project.skills.join(', ') }}</td>
        <td>{{ rangeText(project.start_on, project.end_on) }}</td>
        <td>{{ project.consultant_count }}</td>
        <td><PeriodBadge :status="project.status" /></td>
      </tr>
    </DataTable>
  </div>
  <button v-if="hasMore" class="btn more" type="button" :disabled="pending" @click="loadMore">
    <ChevronDown aria-hidden="true" :size="16" />Afficher plus de projets
  </button>
</template>

<style scoped lang="scss">
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.25rem;

  input[type='search'] {
    flex: 1 1 15rem;
    max-width: 23.75rem;
    min-width: 0;
  }

  select {
    min-width: 14rem;
    max-width: min(100%, 20rem);
  }

  .check {
    flex-basis: 100%;
  }
}

.name {
  font-weight: 700;
}

.client {
  color: inherit;
}

.more {
  display: block;
  margin: 1rem auto 0;
}
</style>
