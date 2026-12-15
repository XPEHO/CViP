<script setup lang="ts">
/** List of the contacts of a client, with their e-mail and phone links and, unless read-only, their edit and delete buttons. */
import type { ClientContact } from '@/api/clients/clients.api'

defineProps<{
  contacts: ClientContact[]
  /** No action offered (archived client). */
  readonly: boolean
}>()
defineEmits<{ edit: [contact: ClientContact]; remove: [contact: ClientContact] }>()

/** `tel:` address of a phone number typed with spaces or punctuation. */
const telHref = (phone: string): string => `tel:${phone.replaceAll(/[^\d+]/g, '')}`
</script>

<template>
  <ul class="contact-list">
    <li v-for="contact in contacts" :key="contact.id">
      <span class="who">
        <b>{{ contact.name }}</b>
        <span v-if="contact.job_title" class="entry-detail">{{ contact.job_title }}</span>
        <span v-if="contact.email || contact.phone" class="entry-detail">
          <a v-if="contact.email" :href="`mailto:${contact.email}`">{{ contact.email }}</a>
          <template v-if="contact.email && contact.phone"> · </template>
          <a v-if="contact.phone" :href="telHref(contact.phone)">{{ contact.phone }}</a>
        </span>
      </span>
      <span v-if="!readonly" class="row-actions">
        <button
          class="btn btn--small"
          type="button"
          :aria-label="`Modifier ${contact.name}`"
          @click="$emit('edit', contact)"
        >
          Modifier
        </button>
        <button
          class="btn btn--small"
          type="button"
          :aria-label="`Supprimer ${contact.name}`"
          @click="$emit('remove', contact)"
        >
          Supprimer
        </button>
      </span>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.contact-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--color-border-soft);

  &:last-child {
    border-bottom: 0;
  }
}

.who {
  min-width: 0;
  overflow-wrap: anywhere;
}

.row-actions {
  display: flex;
  gap: 0.5rem;
}
</style>
