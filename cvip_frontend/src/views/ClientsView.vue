<script setup lang="ts">
/** List of the clients for the commercial team: search, filters, archived clients on request, pages, and the form of a new client. */
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { createClient, listClients } from '@/api/clients/clients.api'
import type { ClientFilters, ClientSummary, ClientValues } from '@/api/clients/clients.api'
import ClientForm from '@/components/ClientForm.vue'
import DataTable from '@/components/DataTable.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useClientOptions } from '@/composables/useClientOptions'
import { usePagedList } from '@/composables/usePagedList'
import { RouteName } from '@/router/route-name'
import { countOf } from '@/services/text'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()
const { status, pending, attempt } = useActionStatus()
const { sectors, owners, loadSectors, loadOwners } = useClientOptions()

const filters = reactive({ q: '', sector_id: '', mine: false, include_archived: false })
const creating = ref(false)

/** Filters the user has set; the others are left out of the request. */
function activeFilters(): ClientFilters {
  const active: ClientFilters = {}
  if (filters.q.trim()) active.q = filters.q.trim()
  if (filters.sector_id) active.sector_id = filters.sector_id
  if (filters.mine) active.mine = true
  if (filters.include_archived) active.include_archived = true
  return active
}

/** Second line of a row: the sector and the city, when they are known. */
const place = (client: ClientSummary): string =>
  [client.sector_name, client.city].filter(Boolean).join(' · ')

const {
  items: clients,
  total,
  hasMore,
  table,
  load,
  search,
  loadMore,
} = usePagedList(listClients, activeFilters, attempt)
const count = computed(() => countOf(total.value, 'client', 'clients'))

/** Opens the form of a new client once its choices are loaded. */
async function openForm(): Promise<void> {
  if (await attempt(loadOwners)) creating.value = true
}

/** Creates the client, then opens its sheet; a refusal keeps the form open with its message. */
async function create(values: ClientValues): Promise<void> {
  await attempt(async () => {
    const client = await createClient(values)
    await router.push({ name: RouteName.Client, params: { id: client.id } })
  })
}

onMounted(() =>
  attempt(async () => {
    await Promise.all([load(), loadSectors()])
  }),
)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Référentiel</p>
        <h1>Clients</h1>
        <p class="page-header__subtitle">{{ count }}</p>
      </div>
      <button v-if="!creating" class="btn btn--primary new-client" type="button" @click="openForm">
        Nouveau client
      </button>
    </header>

    <ClientForm
      v-if="creating"
      title="Nouveau client"
      submit-label="Créer le client"
      :sectors="sectors"
      :owners="owners"
      :default-owner-id="session.user?.id"
      :pending="pending"
      @submit="create"
      @cancel="creating = false"
    />

    <form
      class="card filters"
      role="search"
      aria-label="Filtrer les clients"
      @submit.prevent="search"
    >
      <div class="field">
        <label for="client-q">Rechercher</label>
        <input id="client-q" v-model="filters.q" type="search" placeholder="Raison sociale" />
      </div>
      <div class="field">
        <label for="client-sector-filter">Secteur</label>
        <select id="client-sector-filter" v-model="filters.sector_id" @change="search">
          <option value="">Tous les secteurs</option>
          <option v-for="sector in sectors" :key="sector.id" :value="sector.id">
            {{ sector.name_fr }}
          </option>
        </select>
      </div>
      <label class="check">
        <input id="client-mine" v-model="filters.mine" type="checkbox" @change="search" />
        Mes clients uniquement
      </label>
      <label class="check">
        <input
          id="client-archived"
          v-model="filters.include_archived"
          type="checkbox"
          @change="search"
        />
        Afficher les clients archivés
      </label>
      <button class="btn btn--primary" type="submit">Rechercher</button>
    </form>

    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <div ref="table">
      <DataTable caption="Clients">
        <template #head>
          <tr>
            <th scope="col">Client</th>
            <th scope="col">Responsable d’affaires</th>
            <th scope="col">Contacts</th>
          </tr>
        </template>
        <tr v-for="client in clients" :key="client.id">
          <td class="name">
            <RouterLink :to="{ name: RouteName.Client, params: { id: client.id } }">
              {{ client.name }}
            </RouterLink>
            <span v-if="client.archived_at" class="badge">Archivé</span>
            <span v-if="place(client)" class="entry-detail">{{ place(client) }}</span>
          </td>
          <td>{{ client.owner_name }}</td>
          <td>{{ client.contact_count }}</td>
        </tr>
        <tr v-if="clients.length === 0">
          <td colspan="3">Aucun client trouvé.</td>
        </tr>
      </DataTable>
    </div>
    <button v-if="hasMore" class="btn more" type="button" :disabled="pending" @click="loadMore">
      Afficher plus de clients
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
    flex: 1 1 14rem;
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

  a {
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .badge {
    margin-left: 0.5rem;
  }
}
</style>
