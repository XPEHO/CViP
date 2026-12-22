<script setup lang="ts">
/** Form of a client sheet, to create a client or to edit one; it sends its values and calls nothing. */
import { computed, onMounted, reactive, ref, useId } from 'vue'
import { CITATION_RULE_LABELS } from '@/api/clients/clients.api'
import type { Client, ClientOwner, ClientValues } from '@/api/clients/clients.api'
import type { Sector } from '@/api/referentials/sectors.api'
import { blankToNull } from '@/utils/form-value'

const props = defineProps<{
  /** Heading of the form. */
  title: string
  submitLabel: string
  /** Sectors that can be chosen. */
  sectors: Sector[]
  /** Accounts that can be chosen as business owner. */
  owners: ClientOwner[]
  /** Owner chosen for a new client. */
  defaultOwnerId?: string
  /** Sheet being edited; absent for a new client. */
  client?: Client
  pending: boolean
}>()
const emit = defineEmits<{ submit: [values: ClientValues]; cancel: [] }>()

const headingId = useId()
const heading = ref<HTMLHeadingElement | null>(null)

const form = reactive({
  name: props.client?.name ?? '',
  siret: props.client?.siret ?? '',
  sector_id: props.client?.sector_id ?? '',
  owner_id: props.client?.owner_id ?? props.defaultOwnerId ?? props.owners[0]?.id ?? '',
  address: props.client?.address ?? '',
  postal_code: props.client?.postal_code ?? '',
  city: props.client?.city ?? '',
  country: props.client?.country ?? '',
  email_domain: props.client?.email_domain ?? '',
  citation_rule: props.client?.citation_rule ?? 'citable',
  anonymized_label: props.client?.anonymized_label ?? '',
})

// The current sector and owner stay selectable when the lists no longer offer them (disabled, left).
const sectorOptions = computed(() => {
  const { client } = props
  const known = props.sectors.map((sector) => ({ id: sector.id, name: sector.name_fr }))
  return client?.sector_id && !known.some((sector) => sector.id === client.sector_id)
    ? [...known, { id: client.sector_id, name: client.sector_name ?? client.sector_id }]
    : known
})
const ownerOptions = computed(() => {
  const { client } = props
  return client && !props.owners.some((owner) => owner.id === client.owner_id)
    ? [...props.owners, { id: client.owner_id, name: client.owner_name }]
    : props.owners
})

/** Sends the values typed. */
function submit(): void {
  emit('submit', {
    name: form.name.trim(),
    siret: blankToNull(form.siret),
    sector_id: form.sector_id || null,
    address: blankToNull(form.address),
    postal_code: blankToNull(form.postal_code),
    city: blankToNull(form.city),
    country: blankToNull(form.country),
    email_domain: blankToNull(form.email_domain),
    citation_rule: form.citation_rule,
    anonymized_label:
      form.citation_rule === 'anonymized' ? blankToNull(form.anonymized_label) : null,
    owner_id: form.owner_id,
  })
}

// The form appears on request: its heading takes the focus so the keyboard and screen reader land on it.
onMounted(() => heading.value?.focus())
</script>

<template>
  <form class="card client-form" :aria-labelledby="headingId" @submit.prevent="submit">
    <h2 :id="headingId" ref="heading" tabindex="-1">{{ title }}</h2>
    <div class="field">
      <label for="client-name">Raison sociale</label>
      <input
        id="client-name"
        v-model="form.name"
        type="text"
        required
        maxlength="200"
        autocomplete="off"
      />
    </div>
    <div class="field-row">
      <div class="field">
        <label for="client-siret">SIRET (facultatif)</label>
        <input
          id="client-siret"
          v-model="form.siret"
          type="text"
          inputmode="numeric"
          maxlength="20"
          autocomplete="off"
          aria-describedby="client-siret-hint"
        />
        <span id="client-siret-hint" class="hint">14 chiffres, avec ou sans espaces.</span>
      </div>
      <div class="field">
        <label for="client-sector">Secteur (facultatif)</label>
        <select id="client-sector" v-model="form.sector_id">
          <option value="">Non renseigné</option>
          <option v-for="sector in sectorOptions" :key="sector.id" :value="sector.id">
            {{ sector.name }}
          </option>
        </select>
      </div>
    </div>
    <div class="field">
      <label for="client-owner">Responsable d’affaires</label>
      <select id="client-owner" v-model="form.owner_id" required>
        <option v-for="owner in ownerOptions" :key="owner.id" :value="owner.id">
          {{ owner.name }}
        </option>
      </select>
    </div>
    <div class="field">
      <label for="client-address">Adresse (facultatif)</label>
      <input
        id="client-address"
        v-model="form.address"
        type="text"
        maxlength="300"
        autocomplete="off"
      />
    </div>
    <div class="field-row">
      <div class="field">
        <label for="client-postal-code">Code postal (facultatif)</label>
        <input
          id="client-postal-code"
          v-model="form.postal_code"
          type="text"
          maxlength="20"
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="client-city">Ville (facultatif)</label>
        <input
          id="client-city"
          v-model="form.city"
          type="text"
          maxlength="100"
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="client-country">Pays (facultatif)</label>
        <input
          id="client-country"
          v-model="form.country"
          type="text"
          maxlength="100"
          autocomplete="off"
        />
      </div>
    </div>
    <div class="field">
      <label for="client-email-domain">Domaine e-mail (facultatif)</label>
      <input
        id="client-email-domain"
        v-model="form.email_domain"
        type="text"
        maxlength="253"
        autocomplete="off"
        aria-describedby="client-email-domain-hint"
      />
      <span id="client-email-domain-hint" class="hint"> Sans « @ », par exemple exemple.fr. </span>
    </div>
    <div class="field">
      <label for="client-citation-rule">Présentation sur les CV</label>
      <select id="client-citation-rule" v-model="form.citation_rule">
        <option v-for="(label, rule) in CITATION_RULE_LABELS" :key="rule" :value="rule">
          {{ label }}
        </option>
      </select>
    </div>
    <div v-if="form.citation_rule === 'anonymized'" class="field">
      <label for="client-anonymized-label">Libellé anonymisé</label>
      <input
        id="client-anonymized-label"
        v-model="form.anonymized_label"
        type="text"
        required
        maxlength="200"
        autocomplete="off"
        aria-describedby="client-anonymized-label-hint"
      />
      <span id="client-anonymized-label-hint" class="hint">
        Remplace le nom du client, par exemple « Grande banque régionale ».
      </span>
    </div>
    <div class="actions">
      <button class="btn btn--primary" type="submit" :disabled="pending">{{ submitLabel }}</button>
      <button class="btn" type="button" @click="emit('cancel')">Annuler</button>
    </div>
  </form>
</template>
