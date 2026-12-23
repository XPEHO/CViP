<script setup lang="ts">
/** Window that shares a version: what the client will see, who receives a link, for how long and with the PDF or not. */
import { computed, nextTick, ref, useId, watch } from 'vue'
import { Plus, Send, Undo2 } from '@lucide/vue'
import type { NewShare } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'
import ShareRecipientFields from '@/components/ShareRecipientFields.vue'
import { removeAt } from '@/services/list'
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
const DURATIONS = [7, 15, 30, 90]

const formId = useId()
const recipients = ref([{ name: '', email: '' }])
const days = ref(30)
const allowDownload = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    recipients.value = [{ name: '', email: '' }]
    days.value = 30
    allowDownload.value = false
  },
)

const reader = computed(() => (props.client ? `${props.client} verra` : 'Le client verra'))
const seen = computed(() => {
  const named = props.person ? `au nom de ${props.person}` : 'anonymisé'
  return ` un CV ${named} : ${props.sections.map(sectionInText).join(', ')}.`
})

/** Id of the fields of a recipient. */
const fieldsId = (index: number): string => `${formId}-recipient-${index}`

/** Gives the focus to the name field of a recipient once it is drawn. */
async function focusName(index: number): Promise<void> {
  await nextTick()
  document.getElementById(`${fieldsId(index)}-name`)?.focus()
}

/** Adds an empty recipient, ready to be typed. */
async function add(): Promise<void> {
  recipients.value.push({ name: '', email: '' })
  await focusName(recipients.value.length - 1)
}

/** Takes a recipient off the list. */
async function remove(index: number): Promise<void> {
  recipients.value = removeAt(recipients.value, index)
  await focusName(Math.max(0, index - 1))
}

/** Asks for the links. */
function submit(): void {
  emit('submit', {
    recipients: recipients.value.map(({ name, email }) => ({
      name: name.trim(),
      email: email.trim(),
    })),
    expires_in_days: days.value,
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
      <fieldset>
        <legend>Destinataires</legend>
        <ShareRecipientFields
          v-for="(recipient, i) in recipients"
          :id="fieldsId(i)"
          :key="i"
          v-model:name="recipient.name"
          v-model:email="recipient.email"
          :rank="recipients.length > 1 ? i + 1 : null"
          @remove="remove(i)"
        />
        <button type="button" class="btn btn--quiet" @click="add">
          <Plus aria-hidden="true" :size="16" />Ajouter un destinataire
        </button>
      </fieldset>
      <div class="share__options">
        <div class="field">
          <label :for="`${formId}-days`">Accès ouvert pendant</label>
          <select :id="`${formId}-days`" v-model.number="days">
            <option v-for="duration in DURATIONS" :key="duration" :value="duration">
              {{ duration }} jours
            </option>
          </select>
        </div>
        <label class="check">
          <input v-model="allowDownload" type="checkbox" />
          Autoriser le PDF
        </label>
      </div>
      <p v-if="freezes" class="hint">
        Une fois partagée, la version ne se modifie plus : vous la dupliquerez pour la changer.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" class="btn btn--primary" :form="formId" :disabled="pending">
        <Send aria-hidden="true" :size="16" />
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
