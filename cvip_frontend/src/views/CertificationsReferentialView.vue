<script setup lang="ts">
/** Certifications tab of the referentials: the shared catalogue, with its organizations, merge and deactivation. */
import { computed, ref } from 'vue'
import { certificationsAdmin } from '@/api/referentials/certifications.api'
import type { Certification } from '@/api/referentials/certifications.api'
import DisableDialog from '@/components/DisableDialog.vue'
import MergeDialog from '@/components/MergeDialog.vue'
import ReferentialFormDialog from '@/components/ReferentialFormDialog.vue'
import ReferentialPage from '@/components/ReferentialPage.vue'
import ReferentialTable from '@/components/ReferentialTable.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { distinctValues } from '@/services/referential-admin'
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
} = useReferentialAdmin(certificationsAdmin, { nameOf: (item: Certification) => item.name })

const filter = ref('')
const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((item) => ({
    id: item.id,
    name: item.name,
    synonyms: synonyms.value.get(item.id) ?? [],
    cells: [{ text: item.organization ?? '' }],
    consultants: item.consultant_count,
    active: item.active,
    flags: item.active ? [] : ['off'],
  })),
)
/** Organizations already used, offered to keep their spelling consistent. */
const organizations = computed(() =>
  distinctValues(canonical.value.map((item) => item.organization)),
)

const form = useDialogForm(
  () => editing.value !== null,
  () => ({
    name: editing.value?.item?.name ?? '',
    organization: editing.value?.item?.organization ?? '',
  }),
)

/** Sends the values of the window. */
function submit(): void {
  save({ name: form.name.trim(), organization: blankToNull(form.organization) })
}
</script>

<template>
  <ReferentialPage new-label="Nouvelle certification" @create="edit(null)">
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <ReferentialTable
      v-model:filter="filter"
      caption="Liste des certifications"
      :columns="['Organisme']"
      :rows="rows"
      feminine
      @edit="edit"
      @merge="startMerge"
      @toggle="toggle"
    />

    <ReferentialFormDialog
      :open="editing !== null"
      :title="editing?.item ? 'Modifier la certification' : 'Nouvelle certification'"
      :pending="pending"
      :error="refusal"
      @save="submit"
      @close="editing = null"
    >
      <div class="field">
        <label for="certification-name">Nom</label>
        <input
          id="certification-name"
          v-model="form.name"
          type="text"
          required
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="certification-organization">Organisme (facultatif)</label>
        <input
          id="certification-organization"
          v-model="form.organization"
          type="text"
          list="certification-organizations"
          autocomplete="off"
        />
        <datalist id="certification-organizations">
          <option v-for="organization in organizations" :key="organization" :value="organization" />
        </datalist>
      </div>
    </ReferentialFormDialog>

    <MergeDialog
      :open="merging !== null"
      title="Fusionner la certification"
      :source-name="merging?.name ?? ''"
      :targets="mergeTargets"
      :pending="pending"
      :error="refusal"
      @merge="merge"
      @close="merging = null"
    >
      <template #default="{ target }">
        Les CV qui la citent passent à « {{ target }} ». Chercher « {{ merging?.name }} » la
        trouvera toujours.
      </template>
    </MergeDialog>

    <DisableDialog
      :name="disabling?.name ?? null"
      :pending="pending"
      :error="refusal"
      @confirm="disable"
      @cancel="disabling = null"
    />
  </ReferentialPage>
</template>
