<script setup lang="ts">
/** Levels tab of the referentials: names of the skill scale levels and their deactivation; the ranks stay fixed. */
import { Save, Undo2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { skillLevelsAdmin } from '@/api/referentials/skill-levels.api'
import type { SkillLevel, SkillLevelValues } from '@/api/referentials/skill-levels.api'
import ReferentialList from '@/components/ReferentialList.vue'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { optionalCell } from '@/services/referential-admin'
import type { ReferentialRow } from '@/services/referential-admin'
import { blankToNull } from '@/utils/form-value'

const {
  status,
  mergeable,
  canonical,
  editing,
  formTitle,
  statusLabel,
  startEdit,
  closeEditor,
  save,
  toggle,
} = useReferentialAdmin(skillLevelsAdmin, {
  nameOf: (level: SkillLevel) => level.label_fr,
  gender: 'masculine',
})

const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((level) => ({
    id: level.id,
    name: level.label_fr,
    detail: `Rang ${level.rank}`,
    cells: [optionalCell(level.label_en)],
    active: level.active,
  })),
)

const form = ref({ label_fr: '', label_en: '' })
watch(editing, (current) => {
  const level = current?.item
  form.value = { label_fr: level?.label_fr ?? '', label_en: level?.label_en ?? '' }
})

/** Saves the names of the level being edited. */
async function submit(): Promise<void> {
  const values: SkillLevelValues = {
    label_fr: form.value.label_fr.trim(),
    label_en: blankToNull(form.value.label_en),
  }
  await save(values, values.label_fr)
}
</script>

<template>
  <div>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <div class="panel-columns">
      <ReferentialList
        title="Niveaux"
        name-header="Niveau"
        :columns="['Nom anglais']"
        :rows="rows"
        :mergeable="mergeable"
        :nouns="['niveau', 'niveaux']"
        :status-label="statusLabel"
        @edit="startEdit"
        @toggle="toggle"
      />

      <form v-if="editing" class="card" aria-labelledby="level-form-title" @submit.prevent="submit">
        <h2 id="level-form-title" ref="formTitle" tabindex="-1">
          Modifier « {{ editing.item.label_fr }} »
        </h2>
        <div class="field">
          <label for="level-label-fr">Nom</label>
          <input
            id="level-label-fr"
            v-model="form.label_fr"
            type="text"
            autocomplete="off"
            required
          />
        </div>
        <div class="field">
          <label for="level-label-en">Nom anglais (facultatif)</label>
          <input
            id="level-label-en"
            v-model="form.label_en"
            type="text"
            autocomplete="off"
            lang="en"
          />
        </div>
        <div class="actions">
          <button class="btn btn--primary" type="submit">
            <Save aria-hidden="true" :size="16" />Enregistrer
          </button>
          <button class="btn" type="button" @click="closeEditor">
            <Undo2 aria-hidden="true" :size="16" />Annuler
          </button>
        </div>
      </form>

      <section v-else class="card" aria-labelledby="levels-scale-title">
        <h2 id="levels-scale-title">Échelle des niveaux</h2>
        <p class="hint">
          Les CV notent chaque compétence de 1 à 5 : chaque rang garde sa place, seul son nom se
          modifie. Un niveau désactivé n’est plus proposé à la saisie.
        </p>
      </section>
    </div>
  </div>
</template>
