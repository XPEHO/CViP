<script setup lang="ts">
/** Table of a referential: search and filter, one row per item with its use and state, and its menu of actions. */
import { computed, ref } from 'vue'
import { Merge, Pencil, CircleOff, RotateCcw } from '@lucide/vue'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import DataTable from '@/components/DataTable.vue'
import { rowFilter } from '@/services/referential-admin'
import type { ReferentialRow } from '@/services/referential-admin'
import { countOf } from '@/services/text'

const props = defineProps<{
  /** Name of the table (« Liste des compétences »). */
  caption: string
  /** Headers of the item's own columns, in the order of `ReferentialRow.cells`. */
  columns: string[]
  rows: ReferentialRow[]
  /** Whether the items are feminine (« Désactivée »). */
  feminine?: boolean
  /** Filters beside « Tout » and the disabled items. */
  filters?: { value: string; label: string }[]
  /** Items ticked for an action on several of them; rows have no checkbox when absent. */
  selected?: string[]
}>()
const emit = defineEmits<{
  edit: [id: string]
  merge: [id: string]
  toggle: [id: string]
  'update:selected': [ids: string[]]
}>()

const query = ref('')
const filter = defineModel<string>('filter', { default: '' })
const visibleRows = computed(() => props.rows.filter(rowFilter(query.value, filter.value)))
const activeWord = computed(() => (props.feminine ? 'Active' : 'Actif'))
const disabledWord = computed(() => (props.feminine ? 'Désactivée' : 'Désactivé'))

/** Actions of a row. */
const actionsOf = (row: ReferentialRow): MenuAction[] => [
  { label: 'Modifier', icon: Pencil, run: () => emit('edit', row.id) },
  { label: 'Fusionner avec une autre', icon: Merge, run: () => emit('merge', row.id) },
  {
    label: row.active ? 'Désactiver' : 'Réactiver',
    icon: row.active ? CircleOff : RotateCcw,
    danger: row.active,
    run: () => emit('toggle', row.id),
  },
]

/** Ticks or unticks a row. */
function tick(id: string): void {
  const ids = props.selected ?? []
  emit('update:selected', ids.includes(id) ? ids.filter((held) => held !== id) : [...ids, id])
}
</script>

<template>
  <div>
    <div class="referential-filters">
      <div class="referential-filters__search">
        <label for="referential-search" class="visually-hidden">Rechercher</label>
        <input
          id="referential-search"
          v-model="query"
          type="search"
          autocomplete="off"
          placeholder="Rechercher"
        />
      </div>
      <div class="referential-filters__state">
        <label for="referential-filter" class="visually-hidden">Afficher</label>
        <select id="referential-filter" v-model="filter">
          <option value="">Tout</option>
          <option v-for="option in filters" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
          <option value="off">{{ disabledWord }}s</option>
        </select>
      </div>
      <output class="visually-hidden">
        {{ countOf(visibleRows.length, 'résultat', 'résultats') }}
      </output>
    </div>

    <slot name="selection" />

    <DataTable v-if="visibleRows.length > 0" :caption="caption">
      <template #head>
        <tr>
          <th v-if="selected" scope="col">Choisir</th>
          <th scope="col">Nom</th>
          <th v-for="column in columns" :key="column" scope="col">{{ column }}</th>
          <th scope="col">Utilisation</th>
          <th scope="col">État</th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </template>
      <tr v-for="row in visibleRows" :key="row.id">
        <td v-if="selected">
          <input
            type="checkbox"
            :checked="selected.includes(row.id)"
            :aria-label="`Choisir ${row.name}`"
            @change="tick(row.id)"
          />
        </td>
        <th scope="row">
          <button type="button" class="link-button name" @click="emit('edit', row.id)">
            {{ row.name }}
          </button>
          <span v-if="row.synonyms.length" class="entry-detail">
            Aussi : {{ row.synonyms.join(', ') }}
          </span>
        </th>
        <td v-for="(cell, index) in row.cells" :key="index">
          <span v-if="cell.missing" class="badge badge--warning">{{ cell.text }}</span>
          <template v-else>{{ cell.text }}</template>
        </td>
        <td class="use">{{ countOf(row.consultants, 'consultant', 'consultants') }}</td>
        <td>
          <slot name="state" :row="row">
            <span class="badge" :class="{ 'badge--success': row.active }">
              {{ row.active ? activeWord : disabledWord }}
            </span>
          </slot>
        </td>
        <td>
          <ActionMenu :label="`Actions sur ${row.name}`" :actions="actionsOf(row)" />
        </td>
      </tr>
    </DataTable>
    <p v-else class="card empty">Aucun résultat. Élargissez la recherche.</p>
  </div>
</template>

<style scoped lang="scss">
.referential-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.625rem;
  margin-bottom: 1rem;

  &__search {
    flex: 1 1 15rem;
    max-width: 23.75rem;
  }

  &__state {
    width: 13.5rem;
  }

  input,
  select {
    width: 100%;
  }
}

.use {
  white-space: nowrap;
}

tbody th {
  // Kept readable on a phone, where the table scrolls sideways.
  min-width: 10rem;
  overflow-wrap: anywhere;

  .name {
    color: var(--color-primary);
    font-size: 0.9375rem;
    text-align: left;
  }
}
</style>
