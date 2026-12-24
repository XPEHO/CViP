<script setup lang="ts">
/** Skills tab of the referentials: search, creation, renaming, kind and category, deactivation and merge of duplicates. */
import { Save, Undo2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { SKILL_KIND_LABELS, skillsAdmin } from '@/api/referentials/skills.api'
import type { Skill, SkillKind, SkillValues } from '@/api/referentials/skills.api'
import ComboboxInput from '@/components/ComboboxInput.vue'
import MergeForm from '@/components/MergeForm.vue'
import ReferentialList from '@/components/ReferentialList.vue'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { distinctValues, optionalCell, suggestFrom } from '@/services/referential-admin'
import type { ReferentialRow } from '@/services/referential-admin'
import { blankToNull } from '@/utils/form-value'

/** Values of the skill form, as typed. */
interface SkillForm {
  name: string
  kind: SkillKind
  category: string
}

const {
  status,
  canonical,
  synonyms,
  editing,
  merging,
  mergeable,
  mergeTargets,
  formTitle,
  statusLabel,
  startEdit,
  closeEditor,
  save,
  toggle,
  startMerge,
  closeMerge,
  merge,
} = useReferentialAdmin(skillsAdmin, { nameOf: (skill: Skill) => skill.name, gender: 'feminine' })

const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((skill) => ({
    id: skill.id,
    name: skill.name,
    detail: SKILL_KIND_LABELS[skill.kind],
    cells: [optionalCell(skill.category, 'Aucune')],
    synonyms: synonyms.value.get(skill.id) ?? [],
    active: skill.active,
  })),
)
const categories = computed(() => distinctValues(canonical.value.map((skill) => skill.category)))

/** Empty form of a new skill. */
const emptyForm = (): SkillForm => ({ name: '', kind: 'technical', category: '' })

const form = ref<SkillForm>(emptyForm())
watch(editing, (current) => {
  const skill = current?.item
  form.value = skill
    ? { name: skill.name, kind: skill.kind, category: skill.category ?? '' }
    : emptyForm()
})

/** Categories already used that contain the query, to keep their spelling consistent. */
const suggestCategories = suggestFrom(() => categories.value)

/** Adds the skill, or saves the one being edited. */
async function submit(): Promise<void> {
  const values: SkillValues = {
    name: form.value.name.trim(),
    kind: form.value.kind,
    category: blankToNull(form.value.category),
  }
  if (await save(values, values.name)) form.value = emptyForm()
}
</script>

<template>
  <div>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <div class="panel-columns">
      <ReferentialList
        title="Compétences"
        name-header="Compétence"
        :columns="['Catégorie']"
        :rows="rows"
        :mergeable="mergeable"
        :nouns="['compétence', 'compétences']"
        :status-label="statusLabel"
        @edit="startEdit"
        @merge="startMerge"
        @toggle="toggle"
      />

      <MergeForm
        v-if="merging"
        :key="merging.item.id"
        :source-name="merging.item.name"
        :targets="mergeTargets"
        target-label="Compétence à conserver"
        @merge="merge"
        @cancel="closeMerge"
      />

      <form v-else class="card" aria-labelledby="skill-form-title" @submit.prevent="submit">
        <h2 id="skill-form-title" ref="formTitle" tabindex="-1">
          {{ editing ? `Modifier « ${editing.item.name} »` : 'Nouvelle compétence' }}
        </h2>
        <div class="field">
          <label for="skill-name">Nom</label>
          <input id="skill-name" v-model="form.name" type="text" autocomplete="off" required />
        </div>
        <div class="field">
          <label for="skill-kind">Type</label>
          <select id="skill-kind" v-model="form.kind">
            <option v-for="(label, kind) in SKILL_KIND_LABELS" :key="kind" :value="kind">
              {{ label }}
            </option>
          </select>
        </div>
        <div class="field">
          <label for="skill-category">Catégorie (facultative)</label>
          <ComboboxInput
            id="skill-category"
            v-model="form.category"
            :suggest="suggestCategories"
            described-by="skill-category-hint"
          />
          <p id="skill-category-hint" class="hint">
            Regroupe les compétences sur le CV ; sans catégorie, elles vont dans « Autres
            compétences ».
          </p>
        </div>
        <div class="actions">
          <button class="btn btn--primary" type="submit">
            <Save aria-hidden="true" :size="16" />{{ editing ? 'Enregistrer' : 'Ajouter' }}
          </button>
          <button v-if="editing" class="btn" type="button" @click="closeEditor">
            <Undo2 aria-hidden="true" :size="16" />Annuler
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
