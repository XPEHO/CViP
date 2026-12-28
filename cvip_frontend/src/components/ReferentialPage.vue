<script setup lang="ts">
/** Frame of a referential tab: the title, the button that adds an item, and the tabs. */
import { RouterLink } from 'vue-router'
import { Plus } from '@lucide/vue'
import { RouteName } from '@/router/route-name'

defineProps<{
  /** Name of the button that adds an item; absent when the list is fixed. */
  newLabel?: string
}>()
const emit = defineEmits<{ create: [] }>()

/** Tabs of the referentials, in order. */
const TABS: { name: RouteName; label: string }[] = [
  { name: RouteName.SkillsReferential, label: 'Compétences' },
  { name: RouteName.SkillCategoriesReferential, label: 'Catégories' },
  { name: RouteName.CertificationsReferential, label: 'Certifications' },
  { name: RouteName.SectorsReferential, label: 'Secteurs' },
  { name: RouteName.SkillLevelsReferential, label: 'Niveaux' },
]
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Référentiels</h1>
        <p class="page-header__subtitle">Les listes proposées dans toute l’application.</p>
      </div>
      <button v-if="newLabel" type="button" class="btn btn--primary" @click="emit('create')">
        <Plus aria-hidden="true" :size="16" />{{ newLabel }}
      </button>
    </header>

    <nav class="tabs" aria-label="Référentiels">
      <RouterLink v-for="tab in TABS" :key="tab.name" :to="{ name: tab.name }">
        {{ tab.label }}
      </RouterLink>
    </nav>

    <slot />
  </section>
</template>

<style scoped lang="scss">
// Segmented tabs of the mock-up; the current one is marked by `aria-current`.
.tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.125rem;
  max-width: 100%;
  margin-bottom: 1rem;
  padding: 0.1875rem;
  border-radius: 0.5625rem;
  background: #dbe3ee;

  a {
    display: flex;
    align-items: center;
    min-height: 2.25rem;
    padding: 0.25rem 0.75rem;
    border-radius: 0.4375rem;
    color: var(--color-text-soft);
    font-size: 0.875rem;
    font-weight: 700;
    text-decoration: none;

    &:hover {
      background: #eaf0f7;
    }

    &[aria-current='page'] {
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: 0 1px 3px rgb(6 25 75 / 20%);
    }
  }
}
</style>
