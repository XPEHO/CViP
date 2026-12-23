<script setup lang="ts">
/** « Compléter mon CV »: what each part of the CV still lacks, with the page that fills it. */
import { RouterLink } from 'vue-router'
import type { CvPart } from '@/services/cv-completion'

defineProps<{ parts: CvPart[] }>()
</script>

<template>
  <aside class="card completion" aria-labelledby="completion-title">
    <h2 id="completion-title">Compléter mon CV</h2>
    <ul>
      <li v-for="part in parts" :key="part.label">
        <RouterLink class="completion__row" :to="{ name: part.route, hash: part.hash }">
          <b>{{ part.label }}</b>
          <span :class="['badge', part.todo ? 'badge--warning' : 'badge--success']">{{
            part.todo ?? 'Complet'
          }}</span>
        </RouterLink>
      </li>
    </ul>
    <p class="hint">
      Votre CV est complet et sans tri : ce sont les commerciaux qui choisissent quoi montrer à
      chaque client. L’ordre se change dans Compétences et dans Parcours.
    </p>
  </aside>
</template>

<style scoped lang="scss">
.completion {
  margin: 0;
  padding: 0;

  h2 {
    margin: 0;
    padding: 1rem 1rem 0.5rem;
    font-size: 1.125rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--color-border-soft);
    color: var(--color-text);
    text-decoration: none;

    &:hover {
      background: var(--color-surface-muted);
    }
  }

  > .hint {
    margin: 0;
    padding: 0.625rem 1rem 0.875rem;
  }
}
</style>
