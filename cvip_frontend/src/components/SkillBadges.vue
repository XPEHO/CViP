<script setup lang="ts">
/** Skills of a consultant as a list of badges (the first three, then how many others), or a dash when there are none. */
import { computed } from 'vue'
import { countOf } from '@/services/text'

const props = defineProps<{
  /** Skill names, shown in the given order. */
  skills: string[]
}>()

/** Badges shown before the count of the others, so a row stays short. */
const SHOWN = 3

const shown = computed(() => props.skills.slice(0, SHOWN))
const others = computed(() => props.skills.length - shown.value.length)
const othersText = computed(
  () => `et ${countOf(others.value, 'autre compétence', 'autres compétences')}`,
)
</script>

<template>
  <ul v-if="skills.length" class="skills" aria-label="Compétences">
    <li v-for="skill in shown" :key="skill" class="badge">{{ skill }}</li>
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
