<script setup lang="ts">
/** Read-only "Compétences" card of « Mon CV »: each skill with its level, and the link to the screen where they are edited. */
import { RouterLink } from 'vue-router'
import type { CvSkill } from '@/api/cv/cv.api'
import SkillLevelMeter from '@/components/SkillLevelMeter.vue'
import { RouteName } from '@/router/route-name'

defineProps<{
  skills: CvSkill[]
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
}>()
</script>

<template>
  <section class="card" aria-labelledby="skills-summary-title">
    <h2 id="skills-summary-title">Compétences</h2>
    <ul v-if="skills.length" class="summary">
      <li v-for="skill in skills" :key="skill.name">
        <span class="summary__name">{{ skill.name }}</span>
        <SkillLevelMeter :level="skill.level" :labels="labels" />
      </li>
    </ul>
    <p v-else class="hint">Aucune compétence déclarée pour l’instant.</p>
    <RouterLink :to="{ name: RouteName.MySkills }">Gérer mes compétences</RouterLink>
  </section>
</template>

<style scoped lang="scss">
h2 {
  margin: 0 0 0.75rem;
  font-size: 1.125rem;
}

.summary {
  margin: 0 0 1rem;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 0.75rem;
    padding: 0.375rem 0;
    border-bottom: 1px solid var(--color-border-soft);
  }

  &__name {
    font-weight: 600;
    overflow-wrap: break-word;
  }
}
</style>
