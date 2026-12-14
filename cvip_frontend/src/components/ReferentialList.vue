<script setup lang="ts">
/** List of a referential: search field, table of the items with their columns, synonyms and status, and the buttons that edit, merge or disable an item. */
import { computed, ref } from 'vue'
import DataTable from '@/components/DataTable.vue'
import { rowFilter } from '@/services/referential-admin'
import type { ReferentialRow } from '@/services/referential-admin'
import { countOf } from '@/services/text'

const props = defineProps<{
  /** Heading of the list (« Compétences »). */
  title: string
  /** Header of the name column (« Compétence »). */
  nameHeader: string
  /** Headers of the item's own columns, in the order of `ReferentialRow.cells`. */
  columns: string[]
  rows: ReferentialRow[]
  /** Whether duplicates can be merged: shows the synonyms and the merge button. */
  mergeable: boolean
  /** Singular and plural noun of the count (« compétence », « compétences »). */
  nouns: [string, string]
  /** Status badge text of an item, agreed with its gender. */
  statusLabel: (active: boolean) => string
}>()
const emit = defineEmits<{
  /** Edit the item; the event gives the focus back to its button afterwards. */
  edit: [id: string, event: Event]
  /** Merge the item into another one. */
  merge: [id: string, event: Event]
  /** Disable or enable the item. */
  toggle: [id: string]
}>()

const query = ref('')
const visibleRows = computed(() => props.rows.filter(rowFilter(query.value)))
/** Number of items shown, out of the total while searching. */
const countText = computed(() => {
  const shown = countOf(visibleRows.value.length, props.nouns[0], props.nouns[1])
  return query.value.trim() ? `${shown} sur ${props.rows.length}` : shown
})
</script>

<template>
  <section class="card" aria-labelledby="referential-list-title">
    <h2 id="referential-list-title">{{ title }}</h2>
    <div class="field search">
      <label for="referential-search">Rechercher</label>
      <input
        id="referential-search"
        v-model="query"
        type="search"
        autocomplete="off"
        aria-describedby="referential-count"
      />
      <p id="referential-count" class="hint">{{ countText }}</p>
    </div>

    <DataTable :caption="`Liste des ${nouns[1]}`">
      <template #head>
        <tr>
          <th scope="col">{{ nameHeader }}</th>
          <th v-for="column in columns" :key="column" scope="col">{{ column }}</th>
          <th v-if="mergeable" scope="col">Synonymes</th>
          <th scope="col">Statut</th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </template>
      <tr v-for="row in visibleRows" :key="row.id">
        <th scope="row">
          <span class="name">{{ row.name }}</span>
          <span v-if="row.detail" class="entry-detail">{{ row.detail }}</span>
        </th>
        <td v-for="(cell, index) in row.cells" :key="index" :class="{ muted: cell.muted }">
          {{ cell.text }}
        </td>
        <td v-if="mergeable" :class="{ muted: !row.synonyms?.length }">
          {{ row.synonyms?.join(', ') || 'Aucun' }}
        </td>
        <td>
          <span class="badge" :class="{ 'badge--success': row.active }">
            {{ statusLabel(row.active) }}
          </span>
        </td>
        <td>
          <div class="row-actions">
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Modifier ${row.name}`"
              @click="emit('edit', row.id, $event)"
            >
              Modifier
            </button>
            <button
              v-if="mergeable"
              type="button"
              class="btn btn--small"
              :aria-label="`Fusionner ${row.name}`"
              @click="emit('merge', row.id, $event)"
            >
              Fusionner
            </button>
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`${row.active ? 'Désactiver' : 'Réactiver'} ${row.name}`"
              @click="emit('toggle', row.id)"
            >
              {{ row.active ? 'Désactiver' : 'Réactiver' }}
            </button>
          </div>
        </td>
      </tr>
    </DataTable>
    <p v-if="rows.length > 0 && visibleRows.length === 0" class="hint">
      Aucun résultat pour cette recherche.
    </p>
  </section>
</template>

<style scoped lang="scss">
.search {
  max-width: 24rem;

  .hint {
    margin: 0;
  }
}

// The item name heads its row: body text rather than the small grey style of the column headers.
tbody th {
  color: var(--color-text);
  font-size: 0.875rem;
}

.name {
  display: block;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.muted {
  color: var(--color-muted);
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
</style>
