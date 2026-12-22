<script setup lang="ts">
/** Table of the degrees and certifications of the CV, with their validity in words and edit or remove buttons. */
import { computed } from 'vue'
import { isExpired, isExpiringSoon } from '@/services/certification'
import { formatDate } from '@/utils/date'
import type { TrainingRef, TrainingRow } from '@/services/training'

const props = defineProps<{
  rows: TrainingRow[]
  /** Date the expiry is judged on, `YYYY-MM-DD`. */
  today: string
}>()
const emit = defineEmits<{ edit: [ref: TrainingRef]; remove: [ref: TrainingRef] }>()

/** Validity of an entry in words: a badge for an expired or soon expiring certification, then its date. */
function validityOf(row: TrainingRow): { badge: string | null; text: string } {
  if (row.ref.kind === 'degree') return { badge: null, text: '—' }
  if (row.expiresOn === null) return { badge: null, text: 'Sans expiration' }
  const date = formatDate(row.expiresOn)
  if (isExpired(row.expiresOn, props.today)) return { badge: 'Expirée', text: `le ${date}` }
  if (isExpiringSoon(row.expiresOn, props.today))
    return { badge: 'Expire bientôt', text: `le ${date}` }
  return { badge: null, text: `Expire le ${date}` }
}

const lines = computed(() => props.rows.map((row) => ({ row, validity: validityOf(row) })))
</script>

<template>
  <!-- On a phone the table scrolls within its frame, which the keyboard can focus, not the page. -->
  <section class="table-scroll" tabindex="0" aria-label="Diplômes et certifications">
    <table class="table">
      <caption class="visually-hidden">
        Diplômes, formations continues et certifications
      </caption>
      <thead>
        <tr>
          <th scope="col">Intitulé</th>
          <th scope="col">Obtenu</th>
          <th scope="col">Validité</th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ row, validity } in lines" :key="`${row.ref.kind}-${row.ref.index}`">
          <td>
            <strong>{{ row.title }}</strong>
            <span class="entry-detail">{{ row.subtitle }}</span>
          </td>
          <td>{{ row.obtained ?? '—' }}</td>
          <td>
            <span v-if="validity.badge" class="badge badge--warning">{{ validity.badge }}</span>
            {{ validity.text }}
          </td>
          <td class="row-actions">
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Modifier « ${row.title} »`"
              @click="emit('edit', row.ref)"
            >
              Modifier
            </button>
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Retirer « ${row.title} »`"
              @click="emit('remove', row.ref)"
            >
              Retirer
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped lang="scss">
// On a phone a long badge ("Expire bientôt") may wrap rather than widen its column.
.badge {
  @media (width <= 48rem) {
    white-space: normal;
  }
}

.row-actions {
  text-align: right;
  white-space: nowrap;

  .btn + .btn {
    margin-left: 0.5rem;
  }

  // Stacked on a phone, so the four columns fit without scrolling.
  @media (width <= 48rem) {
    .btn {
      display: flex;
      width: 100%;
    }

    .btn + .btn {
      margin: 0.375rem 0 0;
    }
  }
}
</style>
