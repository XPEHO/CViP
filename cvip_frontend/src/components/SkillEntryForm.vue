<script setup lang="ts">
/** Panel to add or edit a skill of the CV (name from the referential, level, years); the parent saves it. */
import { computed } from 'vue'
import ComboboxInput from '@/components/ComboboxInput.vue'
import type { SkillLevel } from '@/api/referentials/skill-levels.api'
import { MAX_SKILL_LEVEL } from '@/services/skills'
import type { SkillDraft } from '@/services/skills'
import type { ComboboxOption } from '@/utils/combobox-option'
import { numberOrNull } from '@/utils/form-value'

const props = defineProps<{
  /** Name of the skill being edited, `null` when adding one. */
  editing: string | null
  /** The name is already declared on the CV. */
  duplicate: boolean
  /** A save is in progress. */
  pending: boolean
  /** Levels of the scale; the ranks alone are offered while they are not loaded. */
  levels: SkillLevel[]
  /** Referential skills matching a query. */
  suggest: (query: string) => Promise<ComboboxOption[]>
}>()
const emit = defineEmits<{ submit: []; cancel: [] }>()
const draft = defineModel<SkillDraft>({ required: true })

/** Error shown when the skill is already on the CV. */
const DUPLICATE_ERROR = 'Cette compétence est déjà déclarée.'

/** Options of the level field: the names of the scale, or the ranks alone. */
const levelOptions = computed(() =>
  props.levels.length
    ? props.levels.map((level) => ({ rank: level.rank, text: `${level.rank} · ${level.label_fr}` }))
    : Array.from({ length: MAX_SKILL_LEVEL }, (_, i) => ({
        rank: i + 1,
        text: `${i + 1} / ${MAX_SKILL_LEVEL}`,
      })),
)
</script>

<template>
  <section class="card" aria-labelledby="skill-form-title">
    <h2 id="skill-form-title">
      {{ editing ? `Modifier « ${editing} »` : 'Ajouter depuis le référentiel' }}
    </h2>
    <form @submit.prevent="emit('submit')">
      <div class="field">
        <label for="skill-name">Compétence</label>
        <ComboboxInput
          id="skill-name"
          v-model="draft.name"
          :suggest="props.suggest"
          :validity="duplicate ? DUPLICATE_ERROR : ''"
          :described-by="duplicate ? 'skill-name-error' : 'skill-name-hint'"
          required
        />
      </div>
      <p v-if="duplicate" id="skill-name-error" class="hint field-error">{{ DUPLICATE_ERROR }}</p>
      <div class="field-row">
        <div class="field">
          <label for="skill-level">Niveau</label>
          <select id="skill-level" v-model="draft.level">
            <option :value="null">—</option>
            <option v-for="option in levelOptions" :key="option.rank" :value="option.rank">
              {{ option.text }}
            </option>
          </select>
        </div>
        <div class="field">
          <label for="skill-years">Années de pratique</label>
          <input
            id="skill-years"
            :value="draft.years ?? ''"
            type="number"
            min="0"
            max="60"
            @input="draft.years = numberOrNull($event)"
          />
        </div>
      </div>
      <div class="actions">
        <button class="btn btn--primary" type="submit" :disabled="pending">
          {{ editing ? 'Enregistrer' : 'Ajouter' }}
        </button>
        <button v-if="editing" class="btn" type="button" @click="emit('cancel')">Annuler</button>
      </div>
      <p id="skill-name-hint" class="hint">
        Compétence absente du référentiel ? Saisissez son nom : elle y sera ajoutée, et un
        administrateur fusionne les doublons.
      </p>
    </form>
  </section>
</template>
