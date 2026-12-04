<script setup lang="ts">
/** Level of a skill as dots, always followed by its name in text so it never relies on colour alone. */
import { computed } from 'vue'
import { levelText, MAX_SKILL_LEVEL } from '@/services/skills'

const props = defineProps<{
  /** Rank on the scale, `null` when not given. */
  level: number | null
  /** Names of the levels by rank (skill scale referential). */
  labels: ReadonlyMap<number, string>
}>()

const text = computed(() => levelText(props.level, props.labels))
</script>

<template>
  <span class="meter">
    <span class="meter__dots" aria-hidden="true">
      <span
        v-for="rank in MAX_SKILL_LEVEL"
        :key="rank"
        class="meter__dot"
        :class="{ 'meter__dot--on': level !== null && rank <= level }"
      />
    </span>
    <span class="meter__text">{{ text }}</span>
  </span>
</template>

<style scoped lang="scss">
.meter {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;

  &__dots {
    display: inline-flex;
    gap: 0.1875rem;
  }

  // Empty dots keep a border so the scale stays visible in forced colours and when printed.
  &__dot {
    width: 1rem;
    height: 0.375rem;
    border: 1px solid var(--color-primary);
    border-radius: 0.1875rem;

    &--on {
      background: var(--color-primary);
    }
  }

  &__text {
    font-size: 0.8125rem;
    font-weight: 600;
  }
}
</style>
