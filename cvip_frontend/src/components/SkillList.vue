<script setup lang="ts">
/** Skills of the CV in their order, with level, years and use in the experiences, and buttons to move, edit or remove each one. */
import { computed } from 'vue'
import type { CvSkill } from '@/api/cv/cv.api'
import SkillLevelMeter from '@/components/SkillLevelMeter.vue'
import { usageText, type SkillUsage } from '@/services/skill-usage'
import { skillKey } from '@/services/skills'
import { countOf } from '@/services/text'

const props = defineProps<{
  skills: CvSkill[]
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
  /** Use of each skill in the experiences, by skill key. */
  usage: ReadonlyMap<string, SkillUsage>
}>()
const emit = defineEmits<{
  move: [index: number, delta: number]
  edit: [index: number]
  remove: [index: number]
}>()

/** Each skill with its declared years and its use in the experiences written out (`null` when not given or not cited). */
const rows = computed(() =>
  props.skills.map((skill) => {
    const usage = props.usage.get(skillKey(skill.name))
    return {
      skill,
      years: skill.years === null ? null : countOf(skill.years, 'an', 'ans'),
      cited: usage ? usageText(usage) : null,
    }
  }),
)
</script>

<template>
  <ol class="skill-list" aria-label="Compétences, dans l’ordre du CV">
    <li v-for="({ skill, years, cited }, i) in rows" :key="skill.name" class="skill-row">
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
          :id="`skill-up-${i}`"
          type="button"
          class="btn btn--small"
          :aria-label="`Monter la compétence ${skill.name}`"
          @click="emit('move', i, -1)"
        >
          ↑
        </button>
        <button
          :id="`skill-down-${i}`"
          type="button"
          class="btn btn--small"
          :aria-label="`Descendre la compétence ${skill.name}`"
          @click="emit('move', i, 1)"
        >
          ↓
        </button>
        <button
          type="button"
          class="btn btn--small"
          :aria-label="`Modifier « ${skill.name} »`"
          @click="emit('edit', i)"
        >
          Modifier
        </button>
        <button
          type="button"
          class="btn btn--small"
          :aria-label="`Retirer « ${skill.name} »`"
          @click="emit('remove', i)"
        >
          Retirer
        </button>
      </div>
    </li>
  </ol>
</template>

<style scoped lang="scss">
// Every row shares the columns of the list (subgrid): the level column is as wide as its longest
// meter, so dots and years line up from one row to the next; the buttons go under them.
.skill-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  column-gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;

  // On a phone the name takes its own line, the level and years under it.
  @media (width <= 40rem) {
    grid-template-columns: auto minmax(0, 1fr);
  }
}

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
