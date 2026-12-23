<script setup lang="ts">
/** Month and year of a date, as two fields: desktop Firefox and Safari have no month field. */
import { ref, watch } from 'vue'

defineProps<{
  /** Id of the month field. */
  id: string
  label: string
  required?: boolean
}>()
/** `YYYY-MM-DD`, empty until both the month and the year are filled; the day is kept until one of them changes. */
const date = defineModel<string>({ required: true })

/** Years a career can hold. */
const FIRST_YEAR = 1950
const LAST_YEAR = 2100

/** Months by their number. */
const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, '0'),
  label: new Date(2000, index).toLocaleDateString('fr-FR', { month: 'long' }),
}))

const month = ref('')
const year = ref('')

/** Year and month the two fields make, empty while one is missing or unfinished. */
const typed = (): string => {
  const value = Number(year.value)
  return month.value && value >= FIRST_YEAR && value <= LAST_YEAR
    ? `${year.value}-${month.value}`
    : ''
}

watch(
  date,
  (value) => {
    // What the fields already say stays as typed, half a year included.
    if (value.slice(0, 7) === typed()) return
    const [typedYear = '', typedMonth = ''] = value.split('-')
    year.value = typedYear
    month.value = typedMonth
  },
  { immediate: true },
)

/** Gives the date the fields now make. */
function update(): void {
  const next = typed()
  if (next !== date.value.slice(0, 7)) date.value = next ? `${next}-01` : ''
}
</script>

<template>
  <fieldset class="month">
    <legend>{{ label }}</legend>
    <select
      :id="id"
      v-model="month"
      :aria-label="`${label}, mois`"
      :required="required"
      @change="update"
    >
      <option value="">Mois</option>
      <option v-for="option in MONTHS" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <input
      :value="year"
      type="number"
      inputmode="numeric"
      placeholder="Année"
      :min="FIRST_YEAR"
      :max="LAST_YEAR"
      :aria-label="`${label}, année`"
      :required="required || !!month"
      @input="((year = ($event.target as HTMLInputElement).value), update())"
    />
  </fieldset>
</template>

<style scoped lang="scss">
.month {
  display: flex;
  flex: 1 1 14rem;
  gap: 0.5rem;
  min-width: 0;
  margin: 0 0 0.875rem;
  padding: 0;
  border: 0;

  legend {
    margin-bottom: 0.375rem;
    padding: 0;
    color: var(--color-text);
    font-size: 0.875rem;
    font-weight: 700;
  }

  select {
    flex: 1;
    min-width: 0;
  }

  input {
    width: 6rem;
  }
}
</style>
