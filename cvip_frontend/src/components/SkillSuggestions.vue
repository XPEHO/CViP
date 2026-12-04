<script setup lang="ts">
/** Skills cited by the experiences of the CV but not declared yet, each one a button that prepares its addition. */
import type { SkillSuggestion } from '@/services/skill-usage'
import { countOf } from '@/services/text'

defineProps<{
  /** The most cited first. */
  suggestions: SkillSuggestion[]
}>()
const emit = defineEmits<{ add: [suggestion: SkillSuggestion] }>()
</script>

<template>
  <section class="suggestions" aria-labelledby="skill-suggestions-title">
    <h2 id="skill-suggestions-title">Repérées dans vos expériences</h2>
    <p class="hint">
      Citées dans l’environnement technique de vos expériences, pas encore déclarées.
    </p>
    <ul class="suggestions__list">
      <li v-for="suggestion in suggestions" :key="suggestion.name">
        <button type="button" class="btn btn--small" @click="emit('add', suggestion)">
          <span aria-hidden="true">+</span>
          <span class="visually-hidden">Ajouter</span>
          {{ suggestion.name }}
          <span class="suggestions__count"
            >· {{ countOf(suggestion.experiences, 'expérience', 'expériences') }}</span
          >
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.suggestions {
  h2 {
    margin: 0 0 0.25rem;
    font-size: 1rem;
  }

  .hint {
    margin: 0 0 0.75rem;
  }

  &__list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__count {
    color: var(--color-text-soft);
    font-weight: 400;
  }
}
</style>
