<script setup lang="ts">
/** Skills created by consultants and waiting for HR, with who created each, to check or to merge. */
import { Check, Merge } from '@lucide/vue'
import type { SkillToReview } from '@/api/referentials/skills.api'

defineProps<{ skills: readonly SkillToReview[] }>()
const emit = defineEmits<{ check: [id: string]; merge: [id: string] }>()
</script>

<template>
  <section v-if="skills.length > 0" class="card to-check" aria-labelledby="to-check-title">
    <h2 id="to-check-title">
      À vérifier<span class="section-count">{{ skills.length }}</span>
    </h2>
    <p class="hint">Créées à la saisie d’un CV ou d’un projet.</p>
    <ul>
      <li v-for="entry in skills" :key="entry.id">
        <span class="to-check__name">
          <b>{{ entry.name }}</b>
          <span v-if="entry.author_name" class="entry-detail">
            Créée par {{ entry.author_name }}
          </span>
        </span>
        <span class="actions">
          <button
            type="button"
            class="btn"
            :aria-label="`Vérifier ${entry.name}`"
            @click="emit('check', entry.id)"
          >
            <Check aria-hidden="true" :size="16" />Vérifier
          </button>
          <button
            type="button"
            class="btn btn--quiet"
            :aria-label="`Fusionner ${entry.name}`"
            @click="emit('merge', entry.id)"
          >
            <Merge aria-hidden="true" :size="16" />Fusionner
          </button>
        </span>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.to-check {
  margin-bottom: 1rem;

  h2 {
    margin: 0;
    font-size: 1rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding: 0.625rem 0;
    border-top: 1px solid var(--color-border-soft);
  }

  &__name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}
</style>
