<script setup lang="ts">
/** List of the projects of the clients: search, filters, pages, and the form of a new project. */
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { listAllClients } from '@/api/clients/clients.api'
import type { ClientSummary } from '@/api/clients/clients.api'
import { createProject, listProjects, listProjectSkills } from '@/api/projects/projects.api'
import type {
  NewProject,
  PeriodStatus,
  ProjectFilters,
  SkillOption,
} from '@/api/projects/projects.api'
import { suggestSkillNames } from '@/api/referentials/skills.api'
import DataTable from '@/components/DataTable.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import ProjectForm from '@/components/ProjectForm.vue'
import SkillBadges from '@/components/SkillBadges.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { usePagedList } from '@/composables/usePagedList'
import { RouteName } from '@/router/route-name'
import { PERIOD_STATUS_LABELS, periodText } from '@/services/period'
import { countOf } from '@/services/text'

const route = useRoute()
const router = useRouter()
const { status, pending, attempt } = useActionStatus()

/** Client the page was opened for, from its sheet. */
const askedClient = typeof route.query.client === 'string' ? route.query.client : ''

const clients = ref<ClientSummary[]>([])
const skills = ref<SkillOption[]>([])
const filters = reactive({
  q: '',
  client_id: askedClient,
  skill_id: '',
  status: '' as PeriodStatus | '',
  mine: false,
})
const creating = ref(false)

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
  total,
  hasMore,
  table,
  load,
  search,
  loadMore,
} = usePagedList(listProjects, activeFilters, attempt)
const count = computed(() => countOf(total.value, 'projet', 'projets'))

/** Creates the project, then opens its sheet; a refusal keeps the form open with its message. */
async function create(values: NewProject): Promise<void> {
  await attempt(async () => {
    const project = await createProject(values)
    await router.push({ name: RouteName.Project, params: { id: project.id } })
  })
}

onMounted(() =>
  attempt(async () => {
    // Each part shows as soon as it arrives: the list does not wait for the choices of the filters.
    await Promise.all([
      load(),
      listProjectSkills().then((options) => (skills.value = options)),
      listAllClients().then((all) => (clients.value = all)),
    ])
    creating.value = route.query.nouveau !== undefined
  }),
)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Clients</p>
        <h1>Projets</h1>
        <p class="page-header__subtitle">{{ count }}</p>
      </div>
      <button v-if="!creating" class="btn btn--primary" type="button" @click="creating = true">
        Nouveau projet
      </button>
    </header>

    <ProjectForm
      v-if="creating"
      title="Nouveau projet"
      submit-label="Créer le projet"
      :clients="clients"
      :default-client-id="clients.some(({ id }) => id === askedClient) ? askedClient : undefined"
      :pending="pending"
      :suggest="suggestSkillNames"
      @submit="create"
      @cancel="creating = false"
    />

    <form
      class="card filters"
      role="search"
      aria-label="Filtrer les projets"
      @submit.prevent="search"
    >
      <div class="field">
        <label for="project-q">Rechercher</label>
        <input id="project-q" v-model="filters.q" type="search" placeholder="Projet ou client" />
      </div>
      <div class="field">
        <label for="project-client-filter">Client</label>
        <select id="project-client-filter" v-model="filters.client_id" @change="search">
          <option value="">Tous les clients</option>
          <option v-for="client in clients" :key="client.id" :value="client.id">
            {{ client.name }}
          </option>
        </select>
      </div>
      <div class="field">
        <label for="project-skill-filter">Technologie</label>
        <select id="project-skill-filter" v-model="filters.skill_id" @change="search">
          <option value="">Toutes les technologies</option>
          <option v-for="skill in skills" :key="skill.id" :value="skill.id">
            {{ skill.name }}
          </option>
        </select>
      </div>
      <div class="field">
        <label for="project-status-filter">Statut</label>
        <select id="project-status-filter" v-model="filters.status" @change="search">
          <option value="">Tous les statuts</option>
          <option v-for="(label, value) in PERIOD_STATUS_LABELS" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </div>
      <label class="check">
        <input v-model="filters.mine" type="checkbox" @change="search" />
        Mes projets uniquement
      </label>
      <button class="btn btn--primary" type="submit">Rechercher</button>
    </form>

    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <div ref="table">
      <DataTable caption="Projets">
        <template #head>
          <tr>
            <th scope="col">Projet</th>
            <th scope="col">Produits et technologies</th>
            <th scope="col">Période</th>
            <th scope="col">Consultants</th>
            <th scope="col">Statut</th>
          </tr>
        </template>
        <tr v-for="project in projects" :key="project.id">
          <td class="name">
            <RouterLink :to="{ name: RouteName.Project, params: { id: project.id } }">
              {{ project.name }}
            </RouterLink>
            <span class="entry-detail">{{ project.client_name }}</span>
          </td>
          <td><SkillBadges :skills="project.skills" /></td>
          <td>{{ periodText(project.start_on, project.end_on) }}</td>
          <td>{{ project.consultant_count }}</td>
          <td><PeriodBadge :status="project.status" /></td>
        </tr>
        <tr v-if="projects.length === 0">
          <td colspan="5">Aucun projet trouvé.</td>
        </tr>
      </DataTable>
    </div>
    <button v-if="hasMore" class="btn more" type="button" :disabled="pending" @click="loadMore">
      Afficher plus de projets
    </button>
  </section>
</template>

<style scoped lang="scss">
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem 1.25rem;

  .field {
    flex: 1 1 12rem;
    min-width: 0;
    margin-bottom: 0;
  }

  .check {
    flex: 0 0 auto;
  }
}

.more {
  display: block;
  margin: 1rem auto 0;
}

.name {
  font-weight: 700;
}
</style>
