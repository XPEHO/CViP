<script setup lang="ts">
/** Window that shares a version: what the client will see, who receives a link, for how long and with the PDF or not. */
import { computed, ref, useId, watch } from 'vue'
import { Save, Send, Undo2 } from '@lucide/vue'
import type { NewShare } from '@/api/shares/shares.api'
import ModalDialog from '@/components/ModalDialog.vue'
import ShareRecipientsFieldset from '@/components/ShareRecipientsFieldset.vue'
import { MAX_SHARE_DAYS, SHARE_DURATIONS } from '@/services/share-duration'
import { trimmedRecipients } from '@/services/share-text'
import { sectionInText } from '@/services/version-draft'
import type { EditorSection } from '@/services/version-draft'

const props = defineProps<{
  open: boolean
  /** Client of the version, `null` for none. */
  client: string | null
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
const emit = defineEmits<{ submit: [values: NewShare]; close: [] }>()

/** Days during which the links may stay open. */
const DURATIONS = [...SHARE_DURATIONS, MAX_SHARE_DAYS]

const formId = useId()
const recipients = ref([{ name: '', email: '' }])
/** Days chosen in the list, `null` for a number typed by the user. */
const days = ref<number | null>(30)
const typedDays = ref<number | ''>('')
const allowDownload = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    recipients.value = [{ name: '', email: '' }]
    days.value = 30
    typedDays.value = ''
    allowDownload.value = false
  },
)

const reader = computed(() => (props.client ? `${props.client} verra` : 'Le client verra'))
const seen = computed(() => {
  const named = props.person ? `au nom de ${props.person}` : 'anonymisé'
  return ` un CV ${named} : ${props.sections.map(sectionInText).join(', ')}.`
})

/** Asks for the links. */
function submit(): void {
  emit('submit', {
    recipients: trimmedRecipients(recipients.value),
    expires_in_days: days.value ?? Number(typedDays.value),
    allow_download: allowDownload.value,
  })
}
</script>

<template>
  <ModalDialog :open="open" title="Partager cette version" @close="emit('close')">
    <form :id="formId" class="share" @submit.prevent="submit">
      <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
      <p class="share__note">
        <strong>{{ reader }}</strong>{{ seen }}
      </p>
      <ShareRecipientsFieldset v-model="recipients" />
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
