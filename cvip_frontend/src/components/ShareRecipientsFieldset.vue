<script setup lang="ts">
/** People who will each receive a link: a line per person, added or taken off, the focus following. */
import { nextTick, useId } from 'vue'
import { Plus } from '@lucide/vue'
import type { NewShare } from '@/api/shares/shares.api'
import ShareRecipientFields from '@/components/ShareRecipientFields.vue'
import { removeAt } from '@/services/list'

const recipients = defineModel<NewShare['recipients']>({ required: true })
const id = useId()

defineProps<{
  legend?: string
  /** Whether the last line can be taken off, someone else being already chosen. */
  emptiable?: boolean
}>()

/** Id of the fields of a recipient. */
const fieldsId = (index: number): string => `${id}-recipient-${index}`

/** Gives the focus to the name field of a recipient once it is drawn. */
async function focusName(index: number): Promise<void> {
  await nextTick()
  document.getElementById(`${fieldsId(index)}-name`)?.focus()
}

/** Adds an empty recipient, ready to be typed. */
async function add(): Promise<void> {
  // Read before the change: the parent hands the new list back only at the next rendering.
  const index = recipients.value.length
  recipients.value = [...recipients.value, { name: '', email: '' }]
  await focusName(index)
}

/** Takes a recipient off the list. */
async function remove(index: number): Promise<void> {
  recipients.value = removeAt(recipients.value, index)
  await focusName(Math.max(0, index - 1))
}
</script>

<template>
  <fieldset>
    <legend>{{ legend ?? 'Destinataires' }}</legend>
    <ShareRecipientFields
      v-for="(recipient, i) in recipients"
      :id="fieldsId(i)"
      :key="i"
      v-model:name="recipient.name"
      v-model:email="recipient.email"
      :rank="recipients.length > 1 || emptiable ? i + 1 : null"
      @remove="remove(i)"
    />
    <button type="button" class="btn btn--quiet" @click="add">
      <Plus aria-hidden="true" :size="16" />Ajouter un destinataire
    </button>
  </fieldset>
</template>

<style scoped lang="scss">
fieldset {
  display: grid;
  gap: 0.5rem;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 0.5rem;
  padding: 0;
  color: var(--color-text);
  font-size: 0.875rem;
  font-weight: 700;
}

.btn--quiet {
  justify-self: start;
}
</style>
