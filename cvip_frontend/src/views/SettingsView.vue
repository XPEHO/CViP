<script setup lang="ts">
/** « Réglages » of the administrator: the delay after which a CV is to update, and how long the data of a disabled consultant are kept. */
import { computed, onMounted, reactive, ref } from 'vue'
import { Save } from '@lucide/vue'
import { getSettings, updateSettings } from '@/api/settings/settings.api'
import type { Settings } from '@/api/settings/settings.api'
import UnsavedChangesDialog from '@/components/UnsavedChangesDialog.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useToast } from '@/composables/useToast'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'

/** Longest delay the server accepts, in days. */
const MAX_DAYS = 36_500
/** What a refused value is told. */
const DAYS_ERROR = 'Saisissez un nombre entier de jours, de 1 à 36 500.'

/** One card of the page: a setting, its explanation and its own save button. */
const CARDS: {
  key: keyof Settings
  title: string
  text: string
  label: string
  saved: string
}[] = [
  {
    key: 'stale_after_days',
    title: 'Mise à jour des CV',
    text: 'Un CV ni modifié ni confirmé pendant ce délai est signalé « À mettre à jour ».',
    label: 'Délai, en jours',
    saved: 'Délai enregistré',
  },
  {
    key: 'retention_days',
    title: 'Conservation des données',
    text: 'Durée de conservation annoncée à la désactivation d’un consultant. Rien n’est effacé automatiquement.',
    label: 'Conservation, en jours',
    saved: 'Durée enregistrée',
  },
]

const { status, pending, attempt, fail } = useActionStatus()
const toast = useToast()
/** Settings as saved, `null` until read. */
const stored = ref<Settings | null>(null)
/** What is typed in each field. */
const typed = reactive<Partial<Record<keyof Settings, string | number>>>({})

/** Whether what is typed is a whole number of days the server accepts. */
function accepted(key: keyof Settings): boolean {
  const value = Number(typed[key])
  return Number.isInteger(value) && value >= 1 && value <= MAX_DAYS
}

/** Whether a value can be saved: accepted and different from the saved one. */
const savable = (key: keyof Settings): boolean =>
  accepted(key) && Number(typed[key]) !== stored.value?.[key]

/** Whether something typed is not saved. */
const dirty = computed(
  () =>
    stored.value !== null &&
    CARDS.some(({ key }) => String(typed[key]) !== `${stored.value![key]}`),
)

/** Shows these values as the saved ones; a field being typed keeps its text. */
function adopt(settings: Settings, keys = CARDS.map(({ key }) => key)): void {
  stored.value = settings
  for (const key of keys) typed[key] = settings[key]
}

/** Saves one setting; `done` says it, with « Annuler » back to the previous value. */
async function save(key: keyof Settings, value: number, done?: string): Promise<boolean> {
  const previous = stored.value?.[key]
  toast.dismiss()
  const saved = await attempt(async () => adopt(await updateSettings({ [key]: value }), [key]))
  if (saved && done && previous !== undefined) toast.show(done, () => save(key, previous))
  return saved
}

/** Saves every field still to save, before leaving the page. */
async function saveAll(): Promise<boolean> {
  for (const { key } of CARDS) {
    if (String(typed[key]) === `${stored.value?.[key]}`) continue
    // Leaving would drop what cannot be saved without a word.
    if (!savable(key)) {
      fail(DAYS_ERROR)
      return false
    }
    if (!(await save(key, Number(typed[key])))) return false
  }
  return true
}

const { asking, stay, leave, saveAndLeave } = useUnsavedChanges(() => dirty.value)

onMounted(() => attempt(async () => adopt(await getSettings())))
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Réglages</h1>
        <p class="page-header__subtitle">Valables pour toute l’application.</p>
      </div>
    </header>

    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <template v-if="stored">
      <form
        v-for="card in CARDS"
        :key="card.key"
        class="card setting"
        :aria-labelledby="`${card.key}-title`"
        @submit.prevent="save(card.key, Number(typed[card.key]), card.saved)"
      >
        <h2 :id="`${card.key}-title`">{{ card.title }}</h2>
        <p :id="`${card.key}-text`">{{ card.text }}</p>
        <div class="field setting__field">
          <label :for="card.key">{{ card.label }}</label>
          <input
            :id="card.key"
            v-model="typed[card.key]"
            type="number"
            inputmode="numeric"
            min="1"
            :max="MAX_DAYS"
            step="1"
            required
            :aria-invalid="!accepted(card.key) || undefined"
            :aria-describedby="
              accepted(card.key) ? `${card.key}-text` : `${card.key}-text ${card.key}-error`
            "
          />
        </div>
        <p v-if="!accepted(card.key)" :id="`${card.key}-error`" class="hint field-error">
          {{ DAYS_ERROR }}
        </p>
        <button type="submit" class="btn btn--primary" :disabled="pending || !savable(card.key)">
          <Save aria-hidden="true" :size="16" />Enregistrer
        </button>
      </form>
    </template>

    <UnsavedChangesDialog
      :open="asking"
      :pending="pending"
      @stay="stay"
      @leave="leave"
      @save="saveAndLeave(saveAll, null)"
    />
  </section>
</template>

<style scoped lang="scss">
.setting {
  max-width: 35rem;

  p {
    margin: 0 0 1rem;
  }

  &__field {
    max-width: 10.625rem;
  }
}
</style>
