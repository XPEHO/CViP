<script setup lang="ts">
/** Window that adds or changes a degree or a certification of the CV; the parent saves it. */
import { computed, ref, watch } from 'vue'
import { CircleMinus, Save, Undo2 } from '@lucide/vue'
import { suggestCertifications } from '@/api/referentials/certifications.api'
import ComboboxInput from '@/components/ComboboxInput.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import { expiresBeforeObtained } from '@/services/certification'
import { emptyDraft } from '@/services/training'
import type { TrainingDraft } from '@/services/training'
import { numberOrNull, textOrNull } from '@/utils/form-value'
// Some browsers ignore `min` on a date field: the custom validity makes them refuse the form too.
import { vValidity } from '@/utils/validity'

const props = defineProps<{
  /** Entry to type, `null` while the window is closed. */
  entry: TrainingDraft | null
  /** Whether it changes an entry of the CV, which can then be removed. */
  editing: boolean
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: [entry: TrainingDraft]; remove: []; close: [] }>()

/** Error shown when a certification expires before it was obtained. */
const DATES_ERROR = 'La date d’expiration ne peut pas précéder la date d’obtention.'

const draft = ref(emptyDraft())
watch(
  () => props.entry,
  (entry) => {
    if (entry) draft.value = { ...entry }
  },
  { immediate: true },
)

const degree = computed(() => draft.value.kind === 'degree')
/** Id of the « Intitulé » field, whichever of its two forms is shown. */
const TITLE_ID = 'training-title'
const datesInvalid = computed(() => expiresBeforeObtained(draft.value))
const title = computed(
  () =>
    `${props.editing ? 'Modifier' : 'Ajouter'} ${degree.value ? 'un diplôme' : 'une certification'}`,
)

/** Distinct titles of the catalogue matching what the consultant types. */
const suggestTitles = async (query: string): Promise<string[]> => [
  ...new Set((await suggestCertifications(query)).map((item) => item.name)),
]
</script>

<template>
  <ModalDialog :open="entry !== null" :title="title" @close="emit('close')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form id="training-form" @submit.prevent="emit('save', draft)">
      <div class="field">
        <label :for="TITLE_ID">Intitulé</label>
        <input v-if="degree" :id="TITLE_ID" v-model="draft.title" required maxlength="200" />
        <ComboboxInput
          v-else
          :id="TITLE_ID"
          v-model="draft.title"
          :suggest="suggestTitles"
          placeholder="Commencez à taper"
          required
        />
      </div>
      <div class="field">
        <label for="training-organization">{{ degree ? 'École' : 'Organisme' }}</label>
        <input
          id="training-organization"
          :value="draft.organization ?? ''"
          maxlength="200"
          @input="draft.organization = textOrNull($event)"
        />
      </div>
      <div v-if="degree" class="field training-year">
        <label for="training-year">Année</label>
        <input
          id="training-year"
          :value="draft.year ?? ''"
          type="number"
          min="1950"
          max="2100"
          :placeholder="String(new Date().getFullYear())"
          @input="draft.year = numberOrNull($event)"
        />
      </div>
      <div v-else class="field-row">
        <div class="field">
          <label for="training-obtained">Obtenue le</label>
          <input
            id="training-obtained"
            :value="draft.obtained_on ?? ''"
            type="date"
            @input="draft.obtained_on = textOrNull($event)"
          />
        </div>
        <div class="field">
          <label for="training-expires">Expire le (facultatif)</label>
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
      <p v-if="!degree && datesInvalid" id="training-dates-error" class="hint field-error">
        {{ DATES_ERROR }}
      </p>
      <button
        v-if="editing"
        type="button"
        class="btn btn--danger btn--small"
        @click="emit('remove')"
      >
        <CircleMinus aria-hidden="true" :size="16" />Retirer de mon CV
      </button>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button
        type="submit"
        form="training-form"
        class="btn btn--primary"
        :disabled="pending || !draft.title.trim()"
      >
        <Save aria-hidden="true" :size="16" />Enregistrer
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.training-year {
  @media (width > 40rem) {
    max-width: 50%;
  }
}
</style>
