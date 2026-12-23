<script setup lang="ts">
/** Category of the master CV in « Compétences »: its handle, and its skills in the order of the CV. */
import type { CvSkill } from '@/api/cv/cv.api'
import MasterSkill from '@/components/MasterSkill.vue'
import SortableList from '@/components/SortableList.vue'
import SortGrip from '@/components/SortGrip.vue'
import type { PlacedSkill, SkillGroup } from '@/services/skills'

defineProps<{
  group: SkillGroup
  /** Position of the category, for the handle. */
  index: number
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
  /** Use of a skill in the experiences written out, `null` when not cited. */
  cited: (skill: CvSkill) => string | null
}>()
/** Key of a skill in the list. */
const skillKey = (placed: PlacedSkill): string => placed.skill.name

const emit = defineEmits<{
  /** A skill goes from a place of the category to another. */
  move: [from: number, to: number]
  /** Some values of the skill at `index` of the CV changed. */
  change: [index: number, values: Partial<CvSkill>]
  remove: [name: string]
}>()
</script>

<template>
  <section class="card category">
    <div class="category__head">
      <SortGrip :label="group.category" :index="index" />
      <h2>
        {{ group.category }} <span class="section-count">{{ group.skills.length }}</span>
      </h2>
    </div>
    <SortableList
      :items="group.skills"
      :item-key="skillKey"
      @move="(from, to) => emit('move', from, to)"
    >
      <template #default="{ item, index: place }">
        <MasterSkill
          :skill="item.skill"
          :index="place"
          :labels="labels"
          :cited="cited(item.skill)"
          @level="emit('change', item.index, { level: $event })"
          @years="emit('change', item.index, { years: $event })"
          @remove="emit('remove', item.skill.name)"
        />
      </template>
    </SortableList>
  </section>
</template>

<style scoped lang="scss">
// The rows run from one edge of the card to the other.
.category {
  margin: 0;
  padding: 0;
  overflow: clip;

  &__head {
    display: flex;
    align-items: center;
    gap: 0.1875rem;
    padding: 0.75rem 1rem 0.5rem 0.375rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
    }
  }
}
</style>
