<script setup lang="ts">
/** Sectors tab of the referentials: business sectors with their English name, deactivation and merge of duplicates. */
import { Save, Undo2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { sectorsAdmin } from '@/api/referentials/sectors.api'
import type { Sector, SectorValues } from '@/api/referentials/sectors.api'
import MergeForm from '@/components/MergeForm.vue'
import ReferentialList from '@/components/ReferentialList.vue'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { optionalCell } from '@/services/referential-admin'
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
} = useReferentialAdmin(sectorsAdmin, {
  nameOf: (sector: Sector) => sector.name_fr,
  gender: 'masculine',
})

const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((sector) => ({
    id: sector.id,
    name: sector.name_fr,
    cells: [optionalCell(sector.name_en)],
    synonyms: synonyms.value.get(sector.id) ?? [],
    active: sector.active,
  })),
)
/** Empty form of a new sector. */
const emptyForm = () => ({ name_fr: '', name_en: '' })

const form = ref(emptyForm())
watch(editing, (current) => {
  const sector = current?.item
  form.value = sector ? { name_fr: sector.name_fr, name_en: sector.name_en ?? '' } : emptyForm()
})

/** Adds the sector, or saves the one being edited. */
async function submit(): Promise<void> {
  const values: SectorValues = {
    name_fr: form.value.name_fr.trim(),
    name_en: blankToNull(form.value.name_en),
  }
  if (await save(values, values.name_fr)) form.value = emptyForm()
}
</script>

<template>
  <div>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <div class="panel-columns">
      <ReferentialList
        title="Secteurs"
        name-header="Secteur"
        :columns="['Nom anglais']"
        :rows="rows"
        :mergeable="mergeable"
        :nouns="['secteur', 'secteurs']"
        :status-label="statusLabel"
        @edit="startEdit"
        @merge="startMerge"
        @toggle="toggle"
      />

      <MergeForm
        v-if="merging"
        :key="merging.item.id"
        :source-name="merging.item.name_fr"
        :targets="mergeTargets"
        target-label="Secteur à conserver"
        @merge="merge"
        @cancel="closeMerge"
      />

      <form v-else class="card" aria-labelledby="sector-form-title" @submit.prevent="submit">
        <h2 id="sector-form-title" ref="formTitle" tabindex="-1">
          {{ editing ? `Modifier « ${editing.item.name_fr} »` : 'Nouveau secteur' }}
        </h2>
        <div class="field">
          <label for="sector-name-fr">Nom</label>
          <input
            id="sector-name-fr"
            v-model="form.name_fr"
            type="text"
            autocomplete="off"
            required
          />
        </div>
        <div class="field">
          <label for="sector-name-en">Nom anglais (facultatif)</label>
          <input
            id="sector-name-en"
            v-model="form.name_en"
            type="text"
            autocomplete="off"
            lang="en"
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
