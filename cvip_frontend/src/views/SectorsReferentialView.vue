<script setup lang="ts">
/** Sectors tab of the referentials: the business sectors in French and English, merge and deactivation. */
import { computed, ref } from 'vue'
import { sectorsAdmin } from '@/api/referentials/sectors.api'
import type { Sector } from '@/api/referentials/sectors.api'
import DisableDialog from '@/components/DisableDialog.vue'
import MergeDialog from '@/components/MergeDialog.vue'
import ReferentialFormDialog from '@/components/ReferentialFormDialog.vue'
import ReferentialPage from '@/components/ReferentialPage.vue'
import ReferentialTable from '@/components/ReferentialTable.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import type { ReferentialRow } from '@/services/referential-admin'
import { blankToNull } from '@/utils/form-value'

const {
  status,
  refusal,
  pending,
  canonical,
  synonyms,
  editing,
  merging,
  disabling,
  mergeTargets,
  edit,
  save,
  toggle,
  disable,
  startMerge,
  merge,
} = useReferentialAdmin(sectorsAdmin, { nameOf: (item: Sector) => item.name_fr })

const filter = ref('')
const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((item) => ({
    id: item.id,
    name: item.name_fr,
    synonyms: synonyms.value.get(item.id) ?? [],
    cells: [{ text: item.name_en ?? '' }],
    consultants: item.consultant_count,
    active: item.active,
    flags: item.active ? [] : ['off'],
  })),
)
const form = useDialogForm(
  () => editing.value !== null,
  () => ({
    name_fr: editing.value?.item?.name_fr ?? '',
    name_en: editing.value?.item?.name_en ?? '',
  }),
)

/** Sends the values of the window. */
function submit(): void {
  save({ name_fr: form.name_fr.trim(), name_en: blankToNull(form.name_en) })
}
</script>

<template>
  <ReferentialPage new-label="Nouveau secteur" @create="edit(null)">
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <ReferentialTable
      v-model:filter="filter"
      caption="Liste des secteurs"
      :columns="['Nom anglais']"
      :rows="rows"
      @edit="edit"
      @merge="startMerge"
      @toggle="toggle"
    />

    <ReferentialFormDialog
      :open="editing !== null"
      :title="editing?.item ? 'Modifier le secteur' : 'Nouveau secteur'"
      :pending="pending"
      :error="refusal"
      @save="submit"
      @close="editing = null"
    >
      <div class="field">
        <label for="sector-name">Nom</label>
        <input id="sector-name" v-model="form.name_fr" type="text" required autocomplete="off" />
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
    </ReferentialFormDialog>

    <MergeDialog
      :open="merging !== null"
      title="Fusionner le secteur"
      :source-name="merging?.name_fr ?? ''"
      :targets="mergeTargets"
      :pending="pending"
      :error="refusal"
      @merge="merge"
      @close="merging = null"
    >
      <template #default="{ target }">
        Les CV et les clients qui le citent passent à « {{ target }} ». Chercher «
        {{ merging?.name_fr }} » le trouvera toujours.
      </template>
    </MergeDialog>

    <DisableDialog
      :name="disabling?.name_fr ?? null"
      :pending="pending"
      :error="refusal"
      @confirm="disable"
      @cancel="disabling = null"
    />
  </ReferentialPage>
</template>
