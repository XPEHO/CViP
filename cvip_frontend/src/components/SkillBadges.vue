<script setup lang="ts">
/** Skills of a consultant as a list of badges (the first ones, then how many others), or a dash when there are none. */
import { computed } from 'vue'
import { countOf, foldText } from '@/services/text'

const props = withDefaults(
  defineProps<{
    /** Skill names, shown in the given order. */
    skills: string[]
    /** Badges shown before the count of the others, so a row stays short. */
    max?: number
    /** Text searched for: the skills holding it are drawn in blue and come first. */
    search?: string
  }>(),
  { max: 3, search: '' },
)

/** Whether a skill holds the text searched for. */
const matches = (skill: string): boolean =>
  props.search !== '' && foldText(skill).includes(foldText(props.search))

const shown = computed(() => {
  const found = props.skills.filter(matches)
  const rest = props.skills.filter((skill) => !matches(skill))
  return [...found, ...rest].slice(0, props.max)
})
const others = computed(() => props.skills.length - shown.value.length)
const othersText = computed(
  () => `et ${countOf(others.value, 'autre compétence', 'autres compétences')}`,
)
</script>

<template>
  <ul v-if="skills.length" class="skills" aria-label="Compétences">
    <li
      v-for="skill in shown"
      :key="skill"
      :class="['badge', { 'badge--primary': matches(skill) }]"
    >
      {{ skill }}
    </li>
    <li v-if="others" class="badge badge--more">
      <span aria-hidden="true">+{{ others }}</span>
      <span class="visually-hidden">{{ othersText }}</span>
    </li>
  </ul>
  <template v-else>—</template>
</template>

<style scoped lang="scss">
.skills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;

  // Multi-word names wrap inside their badge on narrow screens instead of widening the table; a
  // single word is cut only if it is wider than the column.
  .badge {
    white-space: normal;
    overflow-wrap: break-word;
  }

  .badge--more {
    background: transparent;
    border: 1px solid var(--color-border);
  }
}
</style>
