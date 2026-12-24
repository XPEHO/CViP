<script setup lang="ts">
/** Window that creates or edits a client; it sends its values and calls nothing. */
import { computed } from 'vue'
import { Save, Undo2 } from '@lucide/vue'
import type { Client, ClientOwner, ClientValues } from '@/api/clients/clients.api'
import type { Sector } from '@/api/referentials/sectors.api'
import InfoTip from '@/components/InfoTip.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import SegmentedChoice from '@/components/SegmentedChoice.vue'
import { blankToNull } from '@/utils/form-value'
import { useDialogForm } from '@/composables/useDialogForm'

const props = defineProps<{
  open: boolean
  /** Client being edited; absent for a new one. */
  client?: Client
  /** Sectors that can be chosen. */
  sectors: Sector[]
  /** Accounts that can be chosen as business owner. */
  owners: ClientOwner[]
  /** Owner chosen for a new client. */
  defaultOwnerId?: string
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: [values: ClientValues]; close: [] }>()

const CITATION_OPTIONS = [
  { value: 'citable', label: 'Nommé' },
  { value: 'anonymized', label: 'Anonymisé' },
  { value: 'not_citable', label: 'Non citable' },
]

/** Values the window opens with. */
const initial = () => ({
  name: props.client?.name ?? '',
  siret: props.client?.siret ?? '',
  sector_id: props.client?.sector_id ?? '',
  owner_id: props.client?.owner_id ?? props.defaultOwnerId ?? props.owners[0]?.id ?? '',
  address: props.client?.address ?? '',
  postal_code: props.client?.postal_code ?? '',
  city: props.client?.city ?? '',
  country: props.client ? (props.client.country ?? '') : 'France',
  email_domain: props.client?.email_domain ?? '',
  citation_rule: props.client?.citation_rule ?? 'citable',
  anonymized_label: props.client?.anonymized_label ?? '',
})
const form = useDialogForm(() => props.open, initial)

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
  emit('save', {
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
</script>

<template>
  <ModalDialog
    :open="open"
    :title="client ? 'Modifier le client' : 'Nouveau client'"
    @close="emit('close')"
  >
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="open" id="client-form" class="client-form" @submit.prevent="submit">
      <div class="pair">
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
        <div class="field">
          <InfoTip
            id="client-siret-hint"
            label="Aide : SIRET"
            text="14 chiffres, avec ou sans espaces."
          >
            <label for="client-siret">SIRET (facultatif)</label>
          </InfoTip>
          <input
            id="client-siret"
            v-model="form.siret"
            type="text"
            inputmode="numeric"
            maxlength="20"
            autocomplete="off"
            aria-describedby="client-siret-hint"
          />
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
        <div class="field">
          <label for="client-owner">Responsable d’affaires</label>
          <select id="client-owner" v-model="form.owner_id" required>
            <option v-for="owner in ownerOptions" :key="owner.id" :value="owner.id">
              {{ owner.name }}
            </option>
          </select>
        </div>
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
      <div class="pair">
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
        <div class="field">
          <InfoTip
            id="client-email-domain-hint"
            label="Aide : domaine e-mail"
            text="Sans « @ », par exemple exemple.fr."
          >
            <label for="client-email-domain">Domaine e-mail (facultatif)</label>
          </InfoTip>
          <input
            id="client-email-domain"
            v-model="form.email_domain"
            type="text"
            maxlength="253"
            autocomplete="off"
            placeholder="exemple.fr"
            aria-describedby="client-email-domain-hint"
          />
        </div>
      </div>
      <SegmentedChoice
        v-model="form.citation_rule"
        class="field"
        legend="Sur les CV, ce client est"
        :options="CITATION_OPTIONS"
      />
      <div v-if="form.citation_rule === 'anonymized'" class="field">
        <label for="client-anonymized-label">Libellé affiché à la place</label>
        <input
          id="client-anonymized-label"
          v-model="form.anonymized_label"
          type="text"
          required
          maxlength="200"
          autocomplete="off"
          placeholder="Grande enseigne de distribution"
        />
      </div>
      <p v-else-if="form.citation_rule === 'not_citable'" class="hint">
        Le client n’est pas mentionné sur les CV.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="client-form" class="btn btn--primary" :disabled="pending">
        <Save aria-hidden="true" :size="16" />{{ client ? 'Enregistrer' : 'Créer le client' }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 0.875rem;

  @media (width <= 40rem) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
