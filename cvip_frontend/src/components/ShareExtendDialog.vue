<script setup lang="ts">
/** Window that extends a share by a few days, showing the date it would then close. */
import { computed, ref, useId, watch } from 'vue'
import { CalendarPlus, Undo2 } from '@lucide/vue'
import ModalDialog from '@/components/ModalDialog.vue'
import SegmentedChoice from '@/components/SegmentedChoice.vue'
import {
  addDays,
  longestExtension,
  MAX_SHARE_DAYS,
  SHARE_DURATIONS,
} from '@/services/share-duration'
import { formatDay } from '@/utils/date'

const props = defineProps<{
  open: boolean
  /** Name of the version, and its client when there is one. */
  subject: string
  /** Current end of the share. */
  expiresAt: string
  pending?: boolean
  error?: string | null
}>()
const emit = defineEmits<{ submit: [end: Date]; close: [] }>()

/** Choice of a number of days typed by the user. */
const CUSTOM = 'custom'

const formId = useId()
const choice = ref('30')
const typed = ref<number | ''>('')

const longest = computed(() => (props.open ? longestExtension(props.expiresAt, new Date()) : 0))
const options = computed(() => [
  ...SHARE_DURATIONS.map((days) => ({
    value: String(days),
    label: `${days} jours`,
    disabled: days > longest.value,
  })),
  { value: CUSTOM, label: 'Autre durée' },
])

watch(
  () => props.open,
  (open) => {
    if (!open) return
    typed.value = ''
    // The longest of the usual durations the share still has room for.
    const fitting = SHARE_DURATIONS.filter((days) => days <= longest.value).at(-1)
    choice.value = fitting ? String(fitting) : CUSTOM
  },
  { immediate: true },
)

const days = computed(() => (choice.value === CUSTOM ? typed.value : Number(choice.value)))
/** New end, `null` while the number of days cannot be used. */
const end = computed(() => {
  const count = days.value
  const usable = Number.isInteger(count) && Number(count) >= 1 && Number(count) <= longest.value
  return usable ? addDays(props.expiresAt, Number(count)) : null
})

/** Asks for the new end. */
function submit(): void {
  if (end.value) emit('submit', end.value)
}
</script>

<template>
  <ModalDialog :open="open" title="Prolonger l’accès" @close="emit('close')">
    <form :id="formId" class="extend" @submit.prevent="submit">
      <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
      <p>
        {{ subject }}. L’accès se ferme le <strong>{{ formatDay(expiresAt) }}</strong>.
      </p>
      <p v-if="longest === 0" class="alert">
        Cet accès est déjà ouvert au plus long : {{ MAX_SHARE_DAYS }} jours à partir d’aujourd’hui.
      </p>
      <template v-else>
        <SegmentedChoice v-model="choice" legend="Ajouter" :options="options" />
        <div v-if="choice === CUSTOM" class="field">
          <label :for="`${formId}-days`">Nombre de jours, {{ longest }} au plus</label>
          <input
            :id="`${formId}-days`"
            v-model.number="typed"
            type="number"
            inputmode="numeric"
            min="1"
            :max="longest"
            required
          />
        </div>
        <output class="extend__end">
          <template v-if="end">
            Nouvel accès ouvert jusqu’au <strong>{{ formatDay(end.toISOString()) }}</strong>
          </template>
        </output>
        <p class="hint">Les liens et les mots de passe restent les mêmes.</p>
      </template>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button
        type="submit"
        class="btn btn--primary"
        :form="formId"
        :disabled="pending || longest === 0"
      >
        <CalendarPlus aria-hidden="true" :size="16" />Prolonger
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.extend {
  display: grid;
  gap: 1rem;

  p,
  .field {
    margin: 0;
  }

  input[type='number'] {
    max-width: 8rem;
  }

  &__end:empty {
    display: none;
  }
}
</style>
