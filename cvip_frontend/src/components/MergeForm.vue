<script setup lang="ts">
/** Merge panel of a referential duplicate: choice of the item to keep, then confirmation, a merge being final. */
import { computed, onMounted, ref } from 'vue'
import { Merge, Undo2 } from '@lucide/vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

const props = defineProps<{
  /** Name of the duplicate to merge. */
  sourceName: string
  /** Items that can receive the duplicate. */
  targets: { id: string; name: string }[]
  /** Label of the choice (« Compétence à conserver »). */
  targetLabel: string
}>()
const emit = defineEmits<{
  /** Merge, once confirmed, into the chosen item. */
  merge: [targetId: string]
  cancel: []
}>()

const targetId = ref('')
const confirming = ref(false)
const title = ref<HTMLElement | null>(null)
const submit = ref<HTMLButtonElement | null>(null)
const target = computed(() => props.targets.find((item) => item.id === targetId.value))

/** Merges once confirmed. */
function confirm(): void {
  confirming.value = false
  emit('merge', targetId.value)
}

/** Closes the confirmation without merging, the focus back on the merge button. */
function cancelConfirmation(): void {
  confirming.value = false
  submit.value?.focus()
}

onMounted(() => title.value?.focus())
</script>

<template>
  <div class="merge">
    <form class="card" aria-labelledby="merge-title" @submit.prevent="confirming = true">
      <h2 id="merge-title" ref="title" tabindex="-1">Fusionner « {{ sourceName }} »</h2>
      <p id="merge-hint" class="hint">
        Les CV qui citent « {{ sourceName }} » citeront l’élément choisi, et ce nom en deviendra un
        synonyme, reconnu à la saisie. La fusion est définitive.
      </p>
      <div class="field">
        <label for="merge-target">{{ targetLabel }}</label>
        <select id="merge-target" v-model="targetId" required aria-describedby="merge-hint">
          <option value="" disabled>Choisir…</option>
          <option v-for="item in targets" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </div>
      <div class="actions">
        <button ref="submit" class="btn btn--primary" type="submit">
          <Merge aria-hidden="true" :size="16" />Fusionner
        </button>
        <button class="btn" type="button" @click="emit('cancel')">
          <Undo2 aria-hidden="true" :size="16" />Annuler
        </button>
      </div>
    </form>

    <ConfirmDialog
      :open="confirming"
      title="Confirmer la fusion ?"
      confirm-label="Fusionner"
      :confirm-icon="Merge"
      cancel-label="Annuler"
      :cancel-icon="Undo2"
      @confirm="confirm"
      @cancel="cancelConfirmation"
    >
      <template v-if="target">
        Les CV qui citent « {{ sourceName }} » citeront « {{ target.name }} ». Cette opération ne
        peut pas être annulée.
      </template>
    </ConfirmDialog>
  </div>
</template>
