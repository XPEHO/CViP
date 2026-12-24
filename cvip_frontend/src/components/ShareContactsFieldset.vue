<script setup lang="ts">
/** Contacts of the client to tick as recipients of a link; one without an address is asked for it. */
import { useId } from 'vue'
import type { ClientContact } from '@/api/clients/clients.api'

defineProps<{ client: string; contacts: ClientContact[] }>()
/** Ticked contacts, each with the address typed for one that has none. */
const picked = defineModel<Record<string, string>>({ required: true })
const id = useId()

/** Ticks a contact, or takes it off. */
function toggle(contact: string, checked: boolean): void {
  const rest = Object.entries(picked.value).filter(([key]) => key !== contact)
  picked.value = Object.fromEntries(checked ? [...rest, [contact, '']] : rest)
}
</script>

<template>
  <fieldset>
    <legend>Contacts de {{ client }}</legend>
    <div v-for="contact in contacts" :key="contact.id" class="contact">
      <label class="check">
        <input
          type="checkbox"
          :checked="contact.id in picked"
          @change="toggle(contact.id, ($event.target as HTMLInputElement).checked)"
        />
        <span>
          {{ contact.name }}
          <span class="entry-detail">{{ contact.email ?? 'Sans e-mail' }}</span>
        </span>
      </label>
      <div v-if="!contact.email && contact.id in picked" class="field">
        <label :for="`${id}-${contact.id}`">E-mail de {{ contact.name }}</label>
        <input
          :id="`${id}-${contact.id}`"
          v-model="picked[contact.id]"
          type="email"
          autocomplete="off"
          required
        />
      </div>
    </div>
  </fieldset>
</template>

<style scoped lang="scss">
fieldset {
  display: grid;
  gap: 0.25rem;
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

.check {
  min-height: 2.75rem;
  overflow-wrap: anywhere;
}

.entry-detail {
  display: block;
}

.field {
  margin: 0 0 0.5rem;
}
</style>
