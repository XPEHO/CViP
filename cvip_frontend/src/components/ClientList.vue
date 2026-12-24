<script setup lang="ts">
/** Entries of the list of clients, the one whose sheet is shown marked, with room under it when it unfolds. */
import { onBeforeUnmount, onMounted, onUpdated, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronDown } from '@lucide/vue'
import type { ClientSummary } from '@/api/clients/clients.api'
import { RouteName } from '@/router/route-name'
import { countOf } from '@/services/text'

const props = defineProps<{
  clients: ClientSummary[]
  selectedId: string | null
  /** Whether a row unfolds the sheet under itself, then folds it. */
  foldable?: boolean
}>()
const emit = defineEmits<{
  choose: [id: string]
  /** Element under the unfolded row, where its sheet goes; `null` when no row is unfolded. */
  place: [element: HTMLElement | null]
}>()

const list = useTemplateRef<HTMLUListElement>('list')

/** Whether the sheet of a client is unfolded under its row. */
const unfolded = (id: string): boolean => props.foldable === true && id === props.selectedId

/** Tells the parent where the sheet goes, once the rows are on the page. */
function tellPlace(): void {
  emit('place', list.value?.querySelector<HTMLElement>(':scope > li > .clients__place') ?? null)
}

onMounted(tellPlace)
onUpdated(tellPlace)
onBeforeUnmount(() => emit('place', null))

/** Second line of an entry of the list. */
const detail = (client: ClientSummary): string =>
  [
    client.sector_name,
    client.archived_at ? 'archivé' : countOf(client.project_count, 'projet', 'projets'),
  ]
    .filter(Boolean)
    .join(', ')
</script>

<template>
  <ul ref="list" class="card clients" aria-label="Clients">
    <li v-for="client in clients" :key="client.id">
      <!-- A click with a key held opens another tab: it chooses nothing here. -->
      <RouterLink
        :to="
          unfolded(client.id)
            ? { name: RouteName.Clients }
            : { name: RouteName.Client, params: { id: client.id } }
        "
        :aria-current="client.id === selectedId ? 'true' : undefined"
        :aria-expanded="foldable ? unfolded(client.id) : undefined"
        @click.exact="$emit('choose', client.id)"
      >
        <b>{{ client.name }}</b>
        <span class="entry-detail">{{ detail(client) }}</span>
        <ChevronDown v-if="foldable" class="chevron" aria-hidden="true" :size="18" />
      </RouterLink>
      <div v-if="unfolded(client.id)" class="clients__place" />
    </li>
  </ul>
</template>

<style scoped lang="scss">
.clients {
  margin: 0;
  padding: 0;
  overflow: hidden;
  list-style: none;

  li + li {
    border-top: 1px solid var(--color-border-soft);
  }

  a {
    display: block;
    padding: 0.75rem 1rem;
    color: var(--color-text-soft);
    text-decoration: none;

    b {
      display: block;
      overflow-wrap: anywhere;
    }

    &:hover {
      background: var(--color-primary-faint);
    }

    &:focus-visible {
      outline-offset: -3px;
    }

    &[aria-current] {
      background: var(--color-primary-soft);
      box-shadow: inset 4px 0 var(--color-primary);
    }

    &[aria-expanded] {
      position: relative;
      padding-right: 2.75rem;
    }
  }

  .chevron {
    position: absolute;
    top: calc(50% - 0.5625rem);
    right: 1rem;
    color: var(--color-muted);

    @media (prefers-reduced-motion: no-preference) {
      transition: rotate 0.15s;
    }
  }

  [aria-expanded='true'] .chevron {
    rotate: 180deg;
  }

  // The bar of the row carries on beside its unfolded sheet.
  &__place {
    padding: 0.75rem;
    box-shadow: inset 4px 0 var(--color-primary);
  }
}
</style>
