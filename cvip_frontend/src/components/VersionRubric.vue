<script setup lang="ts">
/** Section of the panel of a version: its title opens and closes it, beside its handle and its checkbox when it moves and hides. */
import { ChevronDown } from '@lucide/vue'
import SortGrip from '@/components/SortGrip.vue'
import { EDITOR_SECTION_LABELS } from '@/services/version-draft'
import type { EditorSection } from '@/services/version-draft'

defineProps<{
  section: EditorSection
  /** Position in the order of the CV, `null` for the section that stays first and shown. */
  index: number | null
  shown?: boolean
  /** Words beside the title: hidden, or what the section holds. */
  state?: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ toggle: [] }>()
</script>

<template>
  <section
    :class="['rubric', { 'rubric--open': open, 'rubric--hidden': index !== null && !shown }]"
  >
    <div :class="['rubric__head', { 'rubric__head--fixed': index === null }]">
      <template v-if="index !== null">
        <SortGrip :label="EDITOR_SECTION_LABELS[section]" :index="index" />
        <input
          type="checkbox"
          :checked="shown"
          :aria-label="`Afficher ${EDITOR_SECTION_LABELS[section]}`"
          @change="emit('toggle')"
        />
      </template>
      <h2>
        <!-- A hidden section has nothing to edit: showing it comes first. -->
        <button
          type="button"
          :data-title="section"
          :aria-expanded="open"
          :disabled="index !== null && !shown"
          @click="open = !open"
        >
          <span class="rubric__name"
            >{{ EDITOR_SECTION_LABELS[section] }}
            <span v-if="state" class="rubric__state">{{ state }}</span></span
          >
          <ChevronDown aria-hidden="true" :size="18" />
        </button>
      </h2>
    </div>
    <div v-if="open" class="rubric__body"><slot /></div>
  </section>
</template>

<style scoped lang="scss">
.rubric {
  border: 1px solid var(--color-border);
  border-radius: 0.6875rem;
  background: var(--color-surface);
  // Clear of the bars that stay over the page on a narrow screen.
  scroll-margin-top: var(--sticky-offset, 0.25rem);

  &--open {
    border-color: var(--color-primary);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 3.375rem;
    padding: 0.3125rem 0.75rem 0.3125rem 0.375rem;

    // In line with the handles of the other sections.
    &--fixed {
      padding-left: 1rem;
    }

    h2 {
      flex: 1;
      min-width: 0;
      margin: 0;
      font-size: 1rem;
    }

    input {
      flex: none;
      margin: 0;
    }

    button[data-title] {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      min-height: 2.75rem;
      padding: 0.25rem 0 0.25rem 0.25rem;
      border: 0;
      background: none;
      color: var(--color-text);
      font: inherit;
      text-align: left;
      cursor: pointer;

      &:disabled {
        color: var(--color-muted);
        cursor: default;
      }

      svg {
        flex: none;
        color: var(--color-text-soft);
      }
    }
  }

  &__name {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.625rem;
  }

  &__state {
    color: var(--color-muted);
    font-size: 0.8125rem;
    font-weight: 500;
  }

  &__body {
    display: grid;
    gap: 0.75rem;
    padding: 0.25rem 0.875rem 1rem;

    > :deep(*) {
      min-width: 0;
      margin-block: 0;
    }
  }
}
</style>
