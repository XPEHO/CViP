<script setup lang="ts">
/** Certifications tab of the referentials: catalogue shared by the CVs, with organization, deactivation and merge of duplicates. */
import { Save, Undo2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { certificationsAdmin } from '@/api/referentials/certifications.api'
import type { Certification, CertificationValues } from '@/api/referentials/certifications.api'
import ComboboxInput from '@/components/ComboboxInput.vue'
import MergeForm from '@/components/MergeForm.vue'
import ReferentialList from '@/components/ReferentialList.vue'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { distinctValues, optionalCell, suggestFrom } from '@/services/referential-admin'
import type { ReferentialRow } from '@/services/referential-admin'
import { blankToNull } from '@/utils/form-value'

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
} = useReferentialAdmin(certificationsAdmin, {
  nameOf: (certification: Certification) => certification.name,
  gender: 'feminine',
})

const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((certification) => ({
    id: certification.id,
    name: certification.name,
    cells: [optionalCell(certification.organization)],
    synonyms: synonyms.value.get(certification.id) ?? [],
    active: certification.active,
  })),
)
const organizations = computed(() =>
  distinctValues(canonical.value.map((certification) => certification.organization)),
)

/** Empty form of a new certification. */
const emptyForm = () => ({ name: '', organization: '' })

const form = ref(emptyForm())
watch(editing, (current) => {
  const certification = current?.item
  form.value = certification
    ? { name: certification.name, organization: certification.organization ?? '' }
    : emptyForm()
})

/** Organizations already used that contain the query, to keep their spelling consistent. */
const suggestOrganizations = suggestFrom(() => organizations.value)

/** Adds the certification, or saves the one being edited. */
async function submit(): Promise<void> {
  const values: CertificationValues = {
    name: form.value.name.trim(),
    organization: blankToNull(form.value.organization),
  }
  if (await save(values, values.name)) form.value = emptyForm()
}
</script>

<template>
  <div>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <div class="panel-columns">
      <ReferentialList
        title="Certifications"
        name-header="Certification"
        :columns="['Organisme']"
        :rows="rows"
        :mergeable="mergeable"
        :nouns="['certification', 'certifications']"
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
        target-label="Certification à conserver"
        @merge="merge"
        @cancel="closeMerge"
      />

      <form v-else class="card" aria-labelledby="certification-form-title" @submit.prevent="submit">
        <h2 id="certification-form-title" ref="formTitle" tabindex="-1">
          {{ editing ? `Modifier « ${editing.item.name} »` : 'Nouvelle certification' }}
        </h2>
        <div class="field">
          <label for="certification-name">Intitulé</label>
          <input
            id="certification-name"
            v-model="form.name"
            type="text"
            autocomplete="off"
            required
          />
        </div>
        <div class="field">
          <label for="certification-organization">Organisme (facultatif)</label>
          <ComboboxInput
            id="certification-organization"
            v-model="form.organization"
            :suggest="suggestOrganizations"
          />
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
