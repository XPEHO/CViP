<script setup lang="ts">
/** Window that creates a version for a consultant, from their master CV or from another version. */
import { computed, ref, useId, watch } from 'vue'
import { FilePlus, Undo2 } from '@lucide/vue'
import ModalDialog from '@/components/ModalDialog.vue'
import SegmentedChoice from '@/components/SegmentedChoice.vue'
import type { VersionCreation } from '@/composables/useVersionCreation'

const props = defineProps<{ creation: VersionCreation }>()

const formId = useId()
const name = ref('')
const clientId = ref('')
const origin = ref('master')
const versionId = ref('')
const isOpen = computed(() => props.creation.choosing || props.creation.consultant !== null)
const title = computed(() =>
  props.creation.choosing
    ? 'Nouvelle version de CV'
    : `Créer une version pour ${props.creation.consultant?.name ?? ''}`,
)

watch(isOpen, (open) => {
  if (!open) return
  name.value = ''
  clientId.value = ''
})
watch(
  () => props.creation.versions,
  (versions) => {
    origin.value = 'master'
    versionId.value = versions[0]?.id ?? ''
  },
  { immediate: true },
)

/** Creates the version with what was typed. */
async function submit(): Promise<void> {
  await props.creation.create({
    name: name.value.trim(),
    client_id: clientId.value || null,
    from: origin.value === 'version' ? versionId.value : null,
  })
}
</script>

<template>
  <ModalDialog :open="isOpen" :title="title" @close="creation.close">
    <form :id="formId" class="creation" @submit.prevent="submit">
      <p v-if="creation.status" class="message message--error" role="alert">
        {{ creation.status.text }}
      </p>
      <div v-if="creation.choosing" class="field">
        <label :for="`${formId}-consultant`">Consultant</label>
        <select
          :id="`${formId}-consultant`"
          required
          :value="creation.consultant?.id ?? ''"
          @change="creation.choose(($event.target as HTMLSelectElement).value)"
        >
          <option value="" disabled>Choisir</option>
          <option v-for="person in creation.consultants" :key="person.id" :value="person.id">
            {{ person.name }}
          </option>
        </select>
      </div>
      <div class="field">
        <label :for="`${formId}-name`">Nom de la version</label>
        <input
          :id="`${formId}-name`"
          v-model="name"
          type="text"
          required
          maxlength="200"
          placeholder="Appel d’offres, poste ou client visé"
        />
      </div>
      <div class="field">
        <label :for="`${formId}-client`">Client</label>
        <select :id="`${formId}-client`" v-model="clientId">
          <option value="">Aucun client</option>
          <option v-for="client in creation.clients" :key="client.id" :value="client.id">
            {{ client.name }}
          </option>
        </select>
      </div>
      <SegmentedChoice
        v-if="creation.versions.length"
        v-model="origin"
        legend="Partir de"
        :options="[
          { value: 'master', label: 'Son CV maître' },
          { value: 'version', label: 'Une version existante' },
        ]"
      />
      <div v-if="origin === 'version'" class="field">
        <label :for="`${formId}-version`">Version</label>
        <select :id="`${formId}-version`" v-model="versionId">
          <option v-for="version in creation.versions" :key="version.id" :value="version.id">
            {{ version.name }}
          </option>
        </select>
      </div>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="creation.close">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" class="btn btn--primary" :form="formId" :disabled="creation.pending">
        <FilePlus aria-hidden="true" :size="16" />Créer et composer
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.creation {
  display: grid;
  gap: 1rem;

  .field,
  p {
    margin: 0;
  }
}
</style>
