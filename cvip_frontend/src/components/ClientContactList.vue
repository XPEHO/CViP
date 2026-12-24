<script setup lang="ts">
/** Contacts of a client, with their e-mail and phone links and, unless read-only, the button that edits each. */
import { Pencil } from '@lucide/vue'
import type { ClientContact } from '@/api/clients/clients.api'

defineProps<{
  contacts: ClientContact[]
  /** No action offered (archived client). */
  readonly: boolean
}>()
defineEmits<{ edit: [contact: ClientContact] }>()

/** `tel:` address of a phone number typed with spaces or punctuation. */
const telHref = (phone: string): string => `tel:${phone.replaceAll(/[^\d+]/g, '')}`
</script>

<template>
  <ul class="contact-list">
    <li v-for="contact in contacts" :key="contact.id" class="item-box">
      <span class="who">
        <b>{{ contact.name }}</b>
        <span class="entry-detail">
          <span v-if="contact.job_title" class="part">{{ contact.job_title }}</span>
          <span v-if="contact.email" class="part">
            <a :href="`mailto:${contact.email}`">{{ contact.email }}</a>
          </span>
          <span v-if="contact.phone" class="part">
            <a :href="telHref(contact.phone)">{{ contact.phone }}</a>
          </span>
        </span>
      </span>
      <button
        v-if="!readonly"
        class="btn btn--quiet"
        type="button"
        :aria-label="`Modifier ${contact.name}`"
        @click="$emit('edit', contact)"
      >
        <Pencil aria-hidden="true" :size="16" />Modifier
      </button>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.contact-list {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.who {
  min-width: 0;
  overflow-wrap: anywhere;
}

.part:not(:last-child)::after {
  content: ', ';
}
</style>
