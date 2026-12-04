<script setup lang="ts">
/** "Formations & certifications" page of the consultant: counters, the degrees and certifications of the master CV, and a panel to add or edit one. */
import { computed, nextTick, ref } from 'vue'
import type { CvContent } from '@/api/cv/cv.api'
import { suggestCertifications } from '@/api/referentials/certifications.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import TrainingEntryForm from '@/components/TrainingEntryForm.vue'
import TrainingTable from '@/components/TrainingTable.vue'
import { useEntryDraft } from '@/composables/useEntryDraft'
import { useMasterCv } from '@/composables/useMasterCv'
import { EXPIRING_SOON_DAYS } from '@/services/certification'
import {
  draftOf,
  emptyDraft,
  trainingCounts,
  trainingRows,
  withDraft,
  withoutEntry,
} from '@/services/training'
import type { TrainingRef } from '@/services/training'
import { localDate } from '@/utils/date'

const { content, status, pending, save: saveCv } = useMasterCv()
const today = localDate(new Date())

const { draft, reset, guard } = useEntryDraft(emptyDraft)
/** Entry shown in the panel, `null` when adding a new one. */
const editing = ref<TrainingRef | null>(null)

const rows = computed(() => (content.value ? trainingRows(content.value) : []))
const counts = computed(() => (content.value ? trainingCounts(content.value, today) : null))

/** Distinct titles of the catalogue matching what the consultant types. */
async function suggestTitles(query: string): Promise<string[]> {
  return [...new Set((await suggestCertifications(query)).map((item) => item.name))]
}

/** Opens the panel on an entry to edit, or on a blank one, and moves the focus to it. */
async function startEntry(ref: TrainingRef | null = null): Promise<void> {
  editing.value = ref
  reset(ref && content.value ? draftOf(content.value, ref) : undefined)
  await nextTick()
  document.getElementById(ref ? 'training-title' : 'training-kind')?.focus()
}

/** Saves the whole master CV with the change, then empties the panel. */
async function save(next: CvContent, done: string): Promise<void> {
  if (!(await saveCv(next, done))) return
  editing.value = null
  reset()
}

/** Saves the entry of the panel. */
async function submit(): Promise<void> {
  if (!content.value) return
  const done = editing.value ? 'Entrée modifiée.' : 'Entrée ajoutée.'
  await save(withDraft(content.value, draft.value, editing.value), done)
}

/** Removes an entry from the CV. */
async function remove(ref: TrainingRef): Promise<void> {
  if (content.value) await save(withoutEntry(content.value, ref), 'Entrée retirée.')
}
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Espace consultant</p>
        <h1>Formations & certifications</h1>
        <p class="page-header__subtitle">
          Diplômes, formations continues et certifications de votre CV maître.
        </p>
      </div>
      <button v-if="content" class="btn btn--primary" type="button" @click="startEntry()">
        <span aria-hidden="true">+</span>Ajouter
      </button>
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <template v-if="counts">
      <dl class="tiles">
        <div class="tile card">
          <dt>Diplômes</dt>
          <dd>{{ counts.degrees }}</dd>
        </div>
        <div class="tile card">
          <dt>Formations continues et certifications</dt>
          <dd>{{ counts.certifications }}</dd>
        </div>
        <div class="tile card" :class="{ 'tile--warning': counts.expired }">
          <dt>Expirées</dt>
          <dd>{{ counts.expired }}</dd>
        </div>
        <div class="tile card" :class="{ 'tile--warning': counts.expiringSoon }">
          <dt>Expirent sous {{ EXPIRING_SOON_DAYS }} jours</dt>
          <dd>{{ counts.expiringSoon }}</dd>
        </div>
      </dl>
      <div class="panel-columns">
        <div class="card">
          <TrainingTable
            v-if="rows.length"
            :rows="rows"
            :today="today"
            @edit="startEntry"
            @remove="remove"
          />
          <p v-else class="hint">Aucun diplôme ni aucune certification pour l’instant.</p>
        </div>
        <TrainingEntryForm
          v-model="draft"
          :editing="editing !== null"
          :pending="pending"
          :suggest="suggestTitles"
          @submit="submit"
          @cancel="startEntry()"
        />
      </div>
    </template>
    <ConfirmDialog
      :open="guard.asking.value"
      title="Quitter sans enregistrer ?"
      confirm-label="Quitter sans enregistrer"
      cancel-label="Rester sur la page"
      @confirm="guard.leave"
      @cancel="guard.stay"
    >
      Votre saisie dans le panneau n’est pas enregistrée : elle sera perdue si vous quittez cette
      page.
    </ConfirmDialog>
  </section>
</template>

<style scoped lang="scss">
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 1rem;
  margin: 0 0 1rem;
}

.tile {
  margin: 0;

  dt {
    color: var(--color-text-soft);
    font-size: 0.875rem;
  }

  dd {
    margin: 0.5rem 0 0;
    font-size: 1.75rem;
    font-weight: 700;
  }

  &--warning {
    background: var(--color-warning-soft);
    border-color: var(--color-warning-line);
    color: var(--color-warning);

    dt {
      color: inherit;
    }
  }
}

// Room for the table on a phone.
.panel-columns .card {
  @media (width <= 48rem) {
    padding: 0.5rem;
  }
}
</style>
