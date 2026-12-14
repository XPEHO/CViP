<script setup lang="ts">
/** Referentials administration for HR and administrators: one tab per referential (skills, levels, certifications, sectors). */
import { RouterLink, RouterView } from 'vue-router'
import { RouteName } from '@/router/route-name'

/** Tabs of the referentials, in order. */
const TABS: { name: RouteName; label: string }[] = [
  { name: RouteName.SkillsReferential, label: 'Compétences' },
  { name: RouteName.SkillLevelsReferential, label: 'Niveaux' },
  { name: RouteName.CertificationsReferential, label: 'Certifications' },
  { name: RouteName.SectorsReferential, label: 'Secteurs' },
]
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Administration</p>
        <h1>Référentiels</h1>
        <p class="page-header__subtitle">
          Compétences, niveaux, certifications et secteurs proposés à la saisie des CV.
        </p>
      </div>
    </header>

    <nav class="tabs" aria-label="Référentiels">
      <RouterLink v-for="tab in TABS" :key="tab.name" :to="{ name: tab.name }">
        {{ tab.label }}
      </RouterLink>
    </nav>

    <RouterView />
  </section>
</template>

<style scoped lang="scss">
// Pills in the style of the mock-up's tabs; the current one is marked by `aria-current`.
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;

  a {
    padding: 0.5rem 0.875rem;
    border-radius: var(--radius-sm);
    background: var(--color-border-soft);
    color: var(--color-text-soft);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      color: var(--color-text);
    }

    &[aria-current='page'] {
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }
  }
}
</style>
