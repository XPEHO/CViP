<script setup lang="ts">
/** Category of the skills of a version: its skills shown, in order, those hidden, and whether it is at the top of the CV. */
import { computed } from 'vue'
import { Plus } from '@lucide/vue'
import type { CvSkill } from '@/api/cv/cv.api'
import SortableList from '@/components/SortableList.vue'
import SortGrip from '@/components/SortGrip.vue'
import { MAX_FEATURED_CATEGORIES, OTHER_SKILLS, TILE_SKILLS } from '@/services/skills'
import { canBeTile } from '@/services/version-draft'
import type { SkillCategory } from '@/services/version-draft'

const props = defineProps<{
  group: SkillCategory
  /** Position among the categories, for the handle. */
  index: number
  /** Categories at the top of the CV. */
  tiles: string[]
}>()
const emit = defineEmits<{
  toggle: [skill: CvSkill]
  toggleTile: []
  move: [from: number, to: number]
}>()

const onTop = computed(() => props.tiles.includes(props.group.category))

/** Why the category cannot go to the top of the CV, if so. */
const refusal = computed(() => {
  if (props.group.category === OTHER_SKILLS) return 'Jamais en haut du CV'
  if (!canBeTile(props.group)) return 'Absente du CV'
  if (!onTop.value && props.tiles.length >= MAX_FEATURED_CATEGORIES)
    return 'Trois catégories au plus en haut du CV'
  return undefined
})
</script>

<template>
  <div class="category item-box">
    <div class="category__head">
      <SortGrip :label="group.category" :index="index" />
      <h3>
        {{ group.category }}
        <span class="hint"
          >{{ group.shown.length }} sur {{ group.shown.length + group.hidden.length }}</span
        >
      </h3>
      <label v-if="canBeTile(group)" class="category__tile" :title="refusal">
        <input
          type="checkbox"
          :checked="onTop"
          :aria-label="`En haut du CV, ${group.category}`"
          :disabled="refusal !== undefined"
          @change="emit('toggleTile')"
        />
        En haut du CV
      </label>
      <span v-else class="category__tile hint">{{ refusal }}</span>
    </div>
    <SortableList
      v-if="group.shown.length"
      class="chips"
      :items="group.shown"
      :item-key="(skill: CvSkill) => skill.name"
      wraps
      whole
      :aria-label="`${group.category}, affichées`"
      @move="(from, to) => emit('move', from, to)"
    >
      <template #default="{ item: skill, index: rank }">
        <button
          type="button"
          :class="['chip', { 'chip--top': onTop && rank < TILE_SKILLS }]"
          :data-skill="skill.name"
          title="Glissez pour ordonner, cliquez pour masquer"
          :aria-label="`${skill.name}, masquer`"
          @click="emit('toggle', skill)"
        >
          {{ skill.name }}
        </button>
      </template>
    </SortableList>
    <ul
      v-if="group.hidden.length"
      class="chips chips--hidden"
      :aria-label="`${group.category}, masquées`"
    >
      <li v-for="skill in group.hidden" :key="skill.name">
        <button
          type="button"
          class="chip chip--hidden"
          :data-skill="skill.name"
          title="Cliquez pour afficher"
          :aria-label="`${skill.name}, afficher`"
          @click="emit('toggle', skill)"
        >
          <Plus aria-hidden="true" :size="12" />{{ skill.name }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.category {
  display: grid;
  gap: 0.5rem;

  &__head {
    display: flex;
    align-items: center;
    gap: 0.625rem;

    [data-sort-grip] {
      margin-left: -0.4375rem;
    }

    h3 {
      flex: 1;
      min-width: 0;
    }

    .hint {
      font-weight: 500;
    }
  }

  &__tile {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.5625rem;
    min-height: 1.75rem;
    font-size: 0.875rem;
    font-weight: 600;

    input {
      margin: 0;
    }
  }
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  min-height: 2.375rem;
  margin: 0;
  padding: 0.1875rem;
  border-radius: var(--radius-sm);
  list-style: none;

  &--hidden {
    background: var(--color-surface-muted);
  }
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 2rem;
  padding: 0.1875rem 0.6875rem;
  border: 1px solid #b9c6d8;
  border-radius: 1rem;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  overflow-wrap: anywhere;
  text-align: left;
  cursor: inherit;

  &:hover {
    border-color: var(--color-primary);
  }

  &--top {
    border-color: var(--color-primary-line);
    background: var(--color-primary-soft);
    color: var(--color-primary-ink);
  }

  &--hidden {
    border-style: dashed;
    background: none;
    color: var(--color-muted);
    cursor: pointer;
  }
}
</style>
