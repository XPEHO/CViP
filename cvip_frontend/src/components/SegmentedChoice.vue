<script setup lang="ts">
/** Choice between a few options drawn side by side, as radio buttons under a visible heading. */
import { useId } from 'vue'

defineProps<{
  /** Heading of the choice. */
  legend: string
  options: { value: string; label: string; disabled?: boolean }[]
  /** The heading is only read out: what surrounds the choice already says it. */
  hideLegend?: boolean
}>()
const value = defineModel<string>({ required: true })
const name = useId()
</script>

<template>
  <fieldset>
    <legend :class="{ 'visually-hidden': hideLegend }">{{ legend }}</legend>
    <div class="segments">
      <label
        v-for="option in options"
        :key="option.value"
        :class="{ chosen: option.value === value, disabled: option.disabled }"
      >
        <input
          v-model="value"
          type="radio"
          :name="name"
          :value="option.value"
          :disabled="option.disabled"
        />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>

<style scoped lang="scss">
fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 0.375rem;
  padding: 0;
  color: var(--color-text);
  font-size: 0.875rem;
  font-weight: 700;
}

.segments {
  display: inline-flex;
  // Stays as wide as its options, whatever holds it.
  width: fit-content;
  flex-wrap: wrap;
  gap: 0.125rem;
  max-width: 100%;
  padding: 0.1875rem;
  border-radius: 0.5625rem;
  background: #dbe3ee;
}

label {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.25rem;
  padding: 0.25rem 0.75rem;
  border-radius: 0.4375rem;
  color: var(--color-text-soft);
  font-size: 0.875rem;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    background: #eaf0f7;
  }

  &:focus-within {
    outline: 3px solid var(--color-primary);
    outline-offset: 1px;
  }

  &.chosen {
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: 0 1px 3px rgb(6 25 75 / 20%);
  }

  &.disabled {
    background: none;
    color: var(--color-muted);
    text-decoration: line-through;
    cursor: not-allowed;
  }
}

// Over its label: the option is drawn by the label, the radio button keeps the keyboard and the click.
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
</style>
