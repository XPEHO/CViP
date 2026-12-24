<script setup lang="ts">
/** Account data of a client: SIRET, business owner, address, e-mail domain and since when it is a client. */
import { computed } from 'vue'
import type { Client } from '@/api/clients/clients.api'

const props = defineProps<{ client: Client }>()

/** Address on one line, from the parts that are known. */
const address = computed(() =>
  [
    props.client.address,
    [props.client.postal_code, props.client.city].filter(Boolean).join(' '),
    props.client.country,
  ]
    .filter(Boolean)
    .join(', '),
)
/** SIRET grouped by the usual blocks (3, 3, 3, 5 digits). */
const siret = computed(() =>
  props.client.siret?.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, '$1 $2 $3 $4'),
)
const since = computed(() => new Date(props.client.created_at).getFullYear())
const facts = computed(() => [
  { term: 'SIRET', value: siret.value },
  { term: 'Responsable d’affaires', value: props.client.owner_name },
  { term: 'Adresse', value: address.value },
  { term: 'Domaine e-mail', value: props.client.email_domain },
  { term: 'Client depuis', value: String(since.value) },
])
</script>

<template>
  <dl class="account">
    <div v-for="fact in facts" :key="fact.term">
      <dt>{{ fact.term }}</dt>
      <dd>{{ fact.value || 'Non renseigné' }}</dd>
    </div>
  </dl>
</template>

<style scoped lang="scss">
.account {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(14.375rem, 100%), 1fr));
  gap: 0.875rem 1.5rem;
  margin: 0;

  dt {
    color: var(--color-muted);
    font-size: 0.8125rem;
  }

  dd {
    margin: 0.125rem 0 0;
    color: var(--color-text);
    font-weight: 600;
    overflow-wrap: anywhere;
  }
}
</style>
