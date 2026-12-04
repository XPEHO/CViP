<script setup lang="ts">
/** Panel to add or edit a degree or a certification of the CV; the parent saves it. */
import { computed } from 'vue'
import ComboboxInput from '@/components/ComboboxInput.vue'
import { expiresBeforeObtained } from '@/services/certification'
import type { TrainingDraft } from '@/services/training'
import { numberOrNull, textOrNull } from '@/utils/form-value'
// Some browsers ignore `min` on a date field: the custom validity makes them refuse the form too.
import { vValidity } from '@/utils/validity'

const props = defineProps<{
  /** Editing an existing entry (its kind can no longer change), rather than adding one. */
  editing: boolean
  /** A save is in progress. */
  pending: boolean
  /** Titles of the shared certification catalogue matching a query. */
  suggest: (query: string) => Promise<string[]>
}>()
const emit = defineEmits<{ submit: []; cancel: [] }>()
const draft = defineModel<TrainingDraft>({ required: true })

/** Error shown when a certification expires before it was obtained. */
const DATES_ERROR = 'La date d’expiration ne peut pas précéder la date d’obtention.'

/** No catalogue for degrees: their title stays free text. */
const noSuggestion = (): Promise<string[]> => Promise.resolve([])

const datesInvalid = computed(() => expiresBeforeObtained(draft.value))
</script>

<template>
  <section class="card" aria-labelledby="training-form-title">
    <h2 id="training-form-title">{{ editing ? 'Modifier l’entrée' : 'Ajouter une entrée' }}</h2>
    <form @submit.prevent="emit('submit')">
      <div class="field">
        <label for="training-kind">Type</label>
        <select id="training-kind" v-model="draft.kind" :disabled="editing">
          <option value="certification">Formation continue ou certification</option>
          <option value="degree">Diplôme</option>
        </select>
      </div>
      <div class="field">
        <label for="training-title">
          {{ draft.kind === 'degree' ? 'Diplôme' : 'Intitulé (catalogue commun)' }}
        </label>
        <ComboboxInput
          id="training-title"
          v-model="draft.title"
          :suggest="draft.kind === 'degree' ? noSuggestion : props.suggest"
          required
        />
      </div>
      <div class="field">
        <label for="training-organization">
          {{ draft.kind === 'degree' ? 'Établissement' : 'Organisme' }}
        </label>
        <input
          id="training-organization"
          :value="draft.organization ?? ''"
          type="text"
          @input="draft.organization = textOrNull($event)"
        />
      </div>
      <div v-if="draft.kind === 'degree'" class="field">
        <label for="training-year">Année</label>
        <input
          id="training-year"
          :value="draft.year ?? ''"
          type="number"
          min="1950"
          max="2100"
          @input="draft.year = numberOrNull($event)"
        />
      </div>
      <div v-else class="field-row">
        <div class="field">
          <label for="training-obtained">Obtenu le</label>
          <input
            id="training-obtained"
            :value="draft.obtained_on ?? ''"
            type="date"
            @input="draft.obtained_on = textOrNull($event)"
          />
        </div>
        <div class="field">
          <label for="training-expires">Expire le (vide si sans fin)</label>
          <input
            id="training-expires"
            v-validity="datesInvalid ? DATES_ERROR : ''"
            :value="draft.expires_on ?? ''"
            type="date"
            :min="draft.obtained_on ?? undefined"
            :aria-invalid="datesInvalid || undefined"
            :aria-describedby="datesInvalid ? 'training-dates-error' : undefined"
            @input="draft.expires_on = textOrNull($event)"
          />
        </div>
      </div>
      <p
        v-if="draft.kind !== 'degree' && datesInvalid"
        id="training-dates-error"
        class="hint field-error"
      >
        {{ DATES_ERROR }}
      </p>
      <div class="actions">
        <button class="btn btn--primary" type="submit" :disabled="pending">Enregistrer</button>
        <button v-if="editing" class="btn" type="button" @click="emit('cancel')">Annuler</button>
      </div>
      <p class="hint">
        Le catalogue commun évite les doublons et rend les certifications cherchables par les
        commerciaux.
      </p>
    </form>
  </section>
</template>
