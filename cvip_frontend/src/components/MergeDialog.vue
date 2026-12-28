<script setup lang="ts">
/** Window that merges an item into another one: the choice of the one kept and what follows, a merge being final. */
import { computed, useId } from 'vue'
import { Merge, Undo2 } from '@lucide/vue'
import ModalDialog from '@/components/ModalDialog.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { foldText } from '@/services/text'

const props = defineProps<{
  open: boolean
  title: string
  /** Name of the item that goes. */
  sourceName: string
  /** Items that can receive it. */
  targets: { id: string; name: string }[]
  pending: boolean
  error: string | null
}>()
const emit = defineEmits<{ merge: [targetId: string]; close: [] }>()
defineSlots<{
  /** What the merge changes, `target` being the name of the item kept. */
  default: (slot: { target: string }) => unknown
}>()

const formId = useId()
/** Offers first an item whose name holds that of the duplicate, or the reverse. */
const likely = (): string => {
  const source = foldText(props.sourceName)
  const near = props.targets.find(({ name }) => {
    const other = foldText(name)
    return other.includes(source) || source.includes(other)
  })
  return (near ?? props.targets[0])?.id ?? ''
}
const form = useDialogForm(
  () => props.open,
  () => ({ target: likely() }),
)
const target = computed(() => props.targets.find(({ id }) => id === form.target))
</script>

<template>
  <ModalDialog :open="open" :title="title" @close="emit('close')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <template v-if="open">
      <p>
        « <b>{{ sourceName }}</b> » disparaît des listes, au profit de :
      </p>
      <form :id="formId" @submit.prevent="emit('merge', form.target)">
        <div class="field">
          <label :for="`${formId}-target`">À conserver</label>
          <select :id="`${formId}-target`" v-model="form.target" required>
            <option v-for="item in targets" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </div>
      </form>
      <p v-if="target"><slot :target="target.name" /></p>
      <p class="alert">Une fusion ne se défait pas.</p>
    </template>
    <template #actions>
      <button type="button" class="btn" data-autofocus @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" :form="formId" class="btn btn--primary" :disabled="pending || !target">
        <Merge aria-hidden="true" :size="16" />Fusionner
      </button>
    </template>
  </ModalDialog>
</template>
