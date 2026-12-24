<script setup lang="ts">
/** Window that shares a version: what the client will see, who receives a link, for how long and with the PDF or not. */
import { computed, ref, useId, watch } from 'vue'
import { Save, Send, Undo2 } from '@lucide/vue'
import type { NewShare } from '@/api/shares/shares.api'
import type { ClientContact } from '@/api/clients/clients.api'
import ModalDialog from '@/components/ModalDialog.vue'
import ShareContactsFieldset from '@/components/ShareContactsFieldset.vue'
import ShareRecipientsFieldset from '@/components/ShareRecipientsFieldset.vue'
import { MAX_SHARE_DAYS, SHARE_DURATIONS } from '@/services/share-duration'
import { trimmedRecipients } from '@/services/share-text'
import { sectionInText } from '@/services/version-draft'
import type { EditorSection } from '@/services/version-draft'

const props = defineProps<{
  open: boolean
  /** Client of the version, `null` for none. */
  client: string | null
  /** Clients one can be attached from, for a version without one that still changes. */
  clients?: { id: string; name: string }[]
  /** Contacts of the client of the version, or of the one chosen. */
  contacts?: ClientContact[]
  /** Name on the CV, `null` when it is anonymized. */
  person: string | null
  /** Sections the client will read. */
  sections: EditorSection[]
  /** Whether changes are saved first. */
  dirty?: boolean
  /** Whether this first share freezes the version. */
  freezes?: boolean
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{
  submit: [values: NewShare, clientId: string | null]
  chooseClient: [id: string | null]
  close: []
}>()

/** Days during which the links may stay open. */
const DURATIONS = [...SHARE_DURATIONS, MAX_SHARE_DAYS]

const formId = useId()
const recipients = ref([{ name: '', email: '' }])
/** Days chosen in the list, `null` for a number typed by the user. */
const days = ref<number | null>(30)
const typedDays = ref<number | ''>('')
const allowDownload = ref(false)
const clientId = ref<string | null>(null)
/** Ticked contacts, each with the address typed for one that has none. */
const picked = ref<Record<string, string>>({})
const nobody = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    recipients.value = [{ name: '', email: '' }]
    days.value = 30
    typedDays.value = ''
    allowDownload.value = false
    clientId.value = null
    picked.value = {}
    nobody.value = false
  },
)

// With contacts to tick, the empty line to type someone else only comes when asked.
watch(
  () => [props.open, props.contacts] as const,
  ([, contacts]) => {
    picked.value = {}
    const typed = recipients.value.filter(({ name, email }) => name || email)
    recipients.value = typed.length || contacts?.length ? typed : [{ name: '', email: '' }]
  },
  { immediate: true },
)

/** Name of the client of the version, or of the one chosen. */
const clientName = computed(
  () => props.client ?? props.clients?.find(({ id }) => id === clientId.value)?.name,
)
const reader = computed(() => `${clientName.value ?? 'Le client'} verra`)
const seen = computed(() => {
  const named = props.person ? `au nom de ${props.person}` : 'anonymisé'
  return ` un CV ${named} : ${props.sections.map(sectionInText).join(', ')}.`
})

/** Ticked contacts, as recipients. */
const fromContacts = computed(() =>
  (props.contacts ?? [])
    .filter(({ id }) => id in picked.value)
    .map(({ id, name, email }) => ({ name, email: email ?? picked.value[id]! })),
)

/** Asks for the links. */
function submit(): void {
  const everyone = [...fromContacts.value, ...recipients.value]
  nobody.value = everyone.length === 0
  if (nobody.value) return
  const values = {
    recipients: trimmedRecipients(everyone),
    expires_in_days: days.value ?? Number(typedDays.value),
    allow_download: allowDownload.value,
  }
  emit('submit', values, clientId.value)
}
</script>

<template>
  <ModalDialog :open="open" title="Partager cette version" @close="emit('close')">
    <form :id="formId" class="share" @submit.prevent="submit">
      <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
      <p class="share__note">
        <strong>{{ reader }}</strong>{{ seen }}
      </p>
      <div v-if="clients" class="field share__client">
        <label :for="`${formId}-client`">Client (facultatif)</label>
        <select
          :id="`${formId}-client`"
          v-model="clientId"
          @change="emit('chooseClient', clientId)"
        >
          <option :value="null">Aucun client</option>
          <option v-for="item in clients" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </div>
      <ShareContactsFieldset
        v-if="clientName && contacts?.length"
        v-model="picked"
        :client="clientName"
        :contacts="contacts"
      />
      <ShareRecipientsFieldset
        v-model="recipients"
        :legend="contacts?.length ? 'Autres destinataires' : undefined"
        :emptiable="!!contacts?.length"
      />
      <p v-if="nobody" class="message message--error" role="alert">
        Cochez un contact ou ajoutez un destinataire.
      </p>
      <div class="share__options">
        <div class="field">
          <label :for="`${formId}-days`">Accès ouvert pendant</label>
          <select :id="`${formId}-days`" v-model="days">
            <option v-for="duration in DURATIONS" :key="duration" :value="duration">
              {{ duration }} jours
            </option>
            <option :value="null">Autre durée</option>
          </select>
        </div>
        <div v-if="days === null" class="field">
          <label :for="`${formId}-typed-days`">Nombre de jours, {{ MAX_SHARE_DAYS }} au plus</label>
          <input
            :id="`${formId}-typed-days`"
            v-model.number="typedDays"
            type="number"
            inputmode="numeric"
            min="1"
            :max="MAX_SHARE_DAYS"
            required
          />
        </div>
        <label class="check">
          <input v-model="allowDownload" type="checkbox" />
          Autoriser le PDF
        </label>
      </div>
      <p v-if="allowDownload" class="hint">
        Chaque PDF portera en filigrane le nom et l’e-mail du destinataire, et la date.
      </p>
      <p v-if="freezes" class="hint">
        Une fois partagée, la version ne se modifie plus : vous la dupliquerez pour la changer.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" class="btn btn--primary" :form="formId" :disabled="pending">
        <component :is="dirty ? Save : Send" aria-hidden="true" :size="16" />
        {{ dirty ? 'Enregistrer et partager' : 'Partager' }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.share {
  display: grid;
  gap: 1rem;

  p {
    margin: 0;
  }

  &__note {
    padding: 0.75rem 0.875rem;
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
    color: var(--color-primary-ink);

    strong {
      color: inherit;
    }
  }

  &__client {
    margin: 0;
  }

  &__options {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    align-items: end;
    gap: 0.5rem 0.875rem;

    .field {
      margin: 0;
    }

    .check {
      min-height: 2.75rem;
    }
  }
}
</style>
