<script setup lang="ts">
/** « Clients et projets » : the clients with the sheet of the one chosen, or the projects of every client. */
import { computed, nextTick, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus, ChevronDown } from '@lucide/vue'
import { createClient, listAllClients, listClients, restoreClient } from '@/api/clients/clients.api'
import type { ClientFilters, ClientSummary, ClientValues } from '@/api/clients/clients.api'
import { createProject } from '@/api/projects/projects.api'
import type { NewProject } from '@/api/projects/projects.api'
import { suggestSkillNames } from '@/api/referentials/skills.api'
import ClientDialog from '@/components/ClientDialog.vue'
import ClientList from '@/components/ClientList.vue'
import ProjectDialog from '@/components/ProjectDialog.vue'
import SegmentedChoice from '@/components/SegmentedChoice.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useClientOptions } from '@/composables/useClientOptions'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { usePagedList } from '@/composables/usePagedList'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import { scrollToElement } from '@/utils/scroll'
import ClientView from './ClientView.vue'
import ProjectsView from './ProjectsView.vue'
import { useAsked } from '@/composables/useAsked'

/** Client of the address; absent on the list and on the projects. */
const props = defineProps<{ id?: string }>()

const session = useSessionStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { status, pending, refusal, attempt } = useActionStatus()
const { sectors, owners, loadSectors, loadOwners } = useClientOptions()

const onProjects = computed(() => route.name === RouteName.Projects)
const views = [
  { value: RouteName.Clients, label: 'Clients' },
  { value: RouteName.Projects, label: 'Tous les projets' },
]
const view = computed({
  get: () => (onProjects.value ? RouteName.Projects : RouteName.Clients),
  set: (name: string) => {
    router.push({ name })
  },
})

// List of the clients.

const filters = reactive({ q: '', mine: false, include_archived: false })

/** Filters the user has set; the others are left out of the request. */
function activeFilters(): ClientFilters {
  const active: ClientFilters = {}
  if (filters.q.trim()) active.q = filters.q.trim()
  if (filters.mine) active.mine = true
  if (filters.include_archived) active.include_archived = true
  return active
}

const {
  items: clients,
  hasMore,
  table,
  load,
  reload,
  search,
  loadMore,
} = usePagedList(listClients, activeFilters, attempt, 'a')
const listed = ref(false)
/** Whether the screen is too narrow for two columns: the sheet then unfolds under the row of its client. */
const narrow = useMediaQuery('(width <= 67.5rem)')
/** Client shown when the address names none: the first one listed, kept while the list is searched. */
const first = ref<string | null>(null)
const selectedId = computed(() => props.id ?? first.value)

/** Loads the list when the view of the clients is first shown, and reads it again on each return to it. */
async function loadList(): Promise<void> {
  if (onProjects.value) return
  if (listed.value) return refresh()
  listed.value = await attempt(load)
}
// Whichever answer fills the list first: a search may overtake the first loading.
watch(clients, ([client]) => {
  // On a narrow screen, an unfolded sheet would push the list away.
  if (!narrow.value) first.value ??= client?.id ?? null
})
watch(narrow, (isNarrow) => {
  if (!isNarrow) first.value ??= clients.value[0]?.id ?? null
})
watch(onProjects, loadList)
onMounted(loadList)

/** Reads the list again after a change of a sheet. */
async function refresh(): Promise<void> {
  await attempt(reload)
}

// Sheet beside the list, or unfolded in it.

const tab = ref('projects')
const sheet = ref<InstanceType<typeof ClientView> | null>(null)
/** Element of the list under the row of the client shown, where its sheet goes on a narrow screen. */
const place = shallowRef<HTMLElement | null>(null)
/** Whether the reader has just unfolded a row, to be brought in view once its sheet is there. */
let unfolding = false

/** Folds the row already unfolded, or remembers that another one is being unfolded. */
function onChoose(id: string): void {
  if (!narrow.value) return
  // The link of the unfolded row leads back to the list: the client kept without an address goes too.
  unfolding = id !== selectedId.value
  if (!unfolding) first.value = null
}

/** Shows a sheet just loaded from its top, under its row brought in view when the reader unfolded it. */
async function onSheetLoaded(): Promise<void> {
  if (sheet.value) (sheet.value.$el as HTMLElement).scrollTop = 0
  if (!unfolding) return
  unfolding = false
  await nextTick()
  // A sheet folded above has moved the row, maybe out of the screen.
  scrollToElement(table.value?.querySelector('[aria-expanded="true"]'), 'start')
}

/** Offers to undo an archiving, and folds the sheet whose row has left the list: it would end up under it, out of sight. */
async function onArchived(id: string): Promise<void> {
  toast.show('Client archivé', () => undoArchiving(id))
  const unfolded = place.value !== null
  await refresh()
  if (!unfolded || id !== selectedId.value || clients.value.some((row) => row.id === id)) return
  first.value = null
  // Going back must not lead to a sheet out of the list.
  await router.replace({ name: RouteName.Clients })
  await nextTick()
  // The focus was in the sheet.
  if (document.activeElement === document.body)
    document.getElementById('contenu')?.focus({ preventScroll: true })
}

/** Restores a client just archived, whether its sheet is still shown or not. */
async function undoArchiving(id: string): Promise<void> {
  const restored = await attempt(async () => {
    const client = await restoreClient(id)
    sheet.value?.update(client)
  })
  if (!restored) return
  toast.show('Client restauré')
  await refresh()
}

// Windows of a new client and of a new project.

const creatingClient = ref(false)
const creatingProject = ref(false)
const projectClients = ref<ClientSummary[]>([])
const projectClient = ref<string | undefined>()

/** Opens the window of a new client once its choices are loaded. */
async function newClient(): Promise<void> {
  const ready = await attempt(async () => {
    await Promise.all([loadSectors(), loadOwners()])
  })
  if (ready) creatingClient.value = true
}

/** Opens the window of a new project, for the client given or the one on screen. */
async function newProject(clientId?: string): Promise<void> {
  const ready = await attempt(async () => {
    projectClients.value = await listAllClients()
  })
  if (!ready) return
  const wanted = clientId ?? (onProjects.value ? route.query.client : selectedId.value)
  projectClient.value = projectClients.value.find(({ id }) => id === wanted)?.id
  creatingProject.value = true
}

/** Creates the client and shows its sheet; a refusal keeps the window open with its message. */
async function addClient(values: ClientValues): Promise<void> {
  await attempt(async () => {
    const client = await createClient(values)
    creatingClient.value = false
    toast.show('Client créé')
    await router.push({ name: RouteName.Client, params: { id: client.id } })
    await reload()
  })
}

/** Creates the project and opens its sheet; a refusal keeps the window open with its message. */
async function addProject(values: NewProject): Promise<void> {
  await attempt(async () => {
    const project = await createProject(values)
    creatingProject.value = false
    toast.show('Projet créé')
    await router.push({ name: RouteName.Project, params: { id: project.id } })
  })
}

useAsked((what) => {
  if (what === 'client') void newClient()
  else if (what === 'projet') void newProject()
})
</script>

<template>
  <section class="page">
    <header class="page-header">
      <h1>Clients et projets</h1>
      <div class="actions">
        <button
          v-if="session.can('manageProjects')"
          class="btn"
          type="button"
          @click="newProject()"
        >
          <Plus aria-hidden="true" :size="16" />Nouveau projet
        </button>
        <button class="btn btn--primary" type="button" @click="newClient">
          <Plus aria-hidden="true" :size="16" />Nouveau client
        </button>
      </div>
    </header>

    <SegmentedChoice
      v-if="session.can('manageProjects')"
      v-model="view"
      legend="Vue"
      hide-legend
      :options="views"
      class="views"
    />

    <output
      v-if="status && !creatingClient && !creatingProject"
      :class="`message message--${status.kind}`"
      >{{ status.text }}</output
    >

    <ProjectsView v-if="onProjects" />
    <div v-else class="split">
      <div class="split__list">
        <form role="search" aria-label="Filtrer les clients" @submit.prevent="search">
          <label for="client-q" class="visually-hidden">Client, secteur ou SIRET</label>
          <input
            id="client-q"
            v-model="filters.q"
            type="search"
            placeholder="Client, secteur ou SIRET"
            @input="search"
          />
          <label class="check">
            <input v-model="filters.mine" type="checkbox" @change="search" />
            Mes clients uniquement
          </label>
          <label class="check">
            <input v-model="filters.include_archived" type="checkbox" @change="search" />
            Afficher les clients archivés
          </label>
        </form>
        <div ref="table">
          <ClientList
            v-if="clients.length"
            :clients="clients"
            :selected-id="selectedId"
            :foldable="narrow"
            @choose="onChoose"
            @place="place = $event"
          />
          <p v-else-if="listed" class="card empty">Aucun client.</p>
        </div>
        <button v-if="hasMore" class="btn" type="button" :disabled="pending" @click="loadMore">
          <ChevronDown aria-hidden="true" :size="16" />Afficher plus de clients
        </button>
      </div>
      <ClientView
        v-if="selectedId"
        :id="selectedId"
        ref="sheet"
        v-model:tab="tab"
        class="split__sheet"
        :place="place"
        @changed="refresh"
        @archived="onArchived"
        @loaded="onSheetLoaded"
        @create-project="newProject"
      />
    </div>

    <ClientDialog
      :open="creatingClient"
      :sectors="sectors"
      :owners="owners"
      :default-owner-id="session.user?.id"
      :pending="pending"
      :error="refusal"
      @save="addClient"
      @close="creatingClient = false"
    />
    <ProjectDialog
      :open="creatingProject"
      :clients="projectClients"
      :default-client-id="projectClient"
      :pending="pending"
      :error="refusal"
      :suggest="suggestSkillNames"
      @save="addProject"
      @close="creatingProject = false"
    />
  </section>
</template>

<style scoped lang="scss">
.views {
  margin-bottom: 1.25rem;
}

.split {
  display: grid;
  grid-template-columns: 20rem minmax(0, 1fr);
  gap: 1.25rem;
  align-items: start;

  @media (width <= 67.5rem) {
    grid-template-columns: minmax(0, 1fr);
  }

  &__list {
    display: grid;
    gap: 0.75rem;
  }

  // Stays in sight beside a long list.
  &__sheet {
    @media (width > 67.5rem) {
      position: sticky;
      top: 1rem;
      // Less its top and the bottom margin of the page, or the end of the page would push its title out.
      max-height: calc(100vh - 1rem - 3.75rem);
      overflow: auto;
    }
  }

  form {
    display: grid;
  }

  form input[type='search'] {
    margin-bottom: 0.75rem;
  }
}
</style>
