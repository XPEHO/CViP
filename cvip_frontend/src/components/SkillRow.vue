<script setup lang="ts">
/** Row of the skill list: name and use in the experiences, level, declared years and buttons to move, edit or remove the skill. */
import { computed } from 'vue'
import type { CvSkill } from '@/api/cv/cv.api'
import SkillLevelMeter from '@/components/SkillLevelMeter.vue'
import { countOf } from '@/services/text'

const props = defineProps<{
  skill: CvSkill
  /** Position of the skill in the CV. */
  index: number
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
  /** Use in the experiences written out, `null` when not cited. */
  cited: string | null
  /** At the top of its category: it cannot move up. */
  first: boolean
  /** At the bottom of its category: it cannot move down. */
  last: boolean
}>()
const emit = defineEmits<{
  move: [delta: number]
  edit: []
  remove: []
}>()

/** Declared years written out, `null` when not given. */
const years = computed(() =>
  props.skill.years === null ? null : countOf(props.skill.years, 'an', 'ans'),
)
</script>

<template>
  <div class="skill-row">
    <span class="skill-row__label">
      <span class="skill-row__name">{{ skill.name }}</span>
      <span v-if="cited" class="skill-row__usage">{{ cited }}</span>
    </span>
    <SkillLevelMeter :level="skill.level" :labels="labels" />
    <!-- Hidden words tell the declared years apart from the duration found in the experiences. -->
    <span v-if="years" class="skill-row__years"
      >{{ years }}<span class="visually-hidden"> de pratique</span></span
    >
    <span v-else class="skill-row__years"
      ><span aria-hidden="true">—</span
      ><span class="visually-hidden">Années de pratique non précisées</span></span
    >
    <div class="skill-row__actions">
      <button
        :id="`skill-up-${index}`"
        type="button"
        class="btn btn--small"
        :aria-label="`Monter la compétence ${skill.name}`"
        :aria-disabled="first"
        @click="emit('move', -1)"
      >
        ↑
      </button>
      <button
        :id="`skill-down-${index}`"
        type="button"
        class="btn btn--small"
        :aria-label="`Descendre la compétence ${skill.name}`"
        :aria-disabled="last"
        @click="emit('move', 1)"
      >
        ↓
      </button>
      <button
        type="button"
        class="btn btn--small"
        :aria-label="`Modifier « ${skill.name} »`"
        @click="emit('edit')"
      >
        Modifier
      </button>
      <button
        type="button"
        class="btn btn--small"
        :aria-label="`Retirer « ${skill.name} »`"
        @click="emit('remove')"
      >
        Retirer
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
// The row takes the columns of the list (subgrid), so that its cells line up with the other rows.
.skill-row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  row-gap: 0.5rem;
  padding: 0.625rem 0;
  border-bottom: 1px solid var(--color-border-soft);

  &__label {
    display: flex;
    flex-direction: column;

    @media (width <= 40rem) {
      grid-column: 1 / -1;
    }
  }

  &__name {
    font-weight: 600;
    overflow-wrap: break-word;
  }

  &__usage {
    color: var(--color-text-soft);
    font-size: 0.8125rem;
  }

  &__years {
    justify-self: end;
    color: var(--color-text-soft);
    font-size: 0.875rem;
    white-space: nowrap;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    grid-column: 1 / -1;
    gap: 0.25rem;
  }
}
</style>
