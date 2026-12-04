/** Levels of the skill scale, read once per screen. */
import { computed, onMounted, ref } from 'vue'
import { listSkillLevels } from '@/api/referentials/skill-levels.api'
import type { SkillLevel } from '@/api/referentials/skill-levels.api'

/** Levels of the scale and their names by rank; without an answer, a level is written as its rank. */
export function useSkillLevels() {
  const levels = ref<SkillLevel[]>([])
  const labels = computed<ReadonlyMap<number, string>>(
    () => new Map(levels.value.map((level) => [level.rank, level.label_fr])),
  )

  onMounted(async () => {
    try {
      levels.value = await listSkillLevels()
    } catch {
      // The screen stays usable: the level is then written "Niveau n/5".
    }
  })

  return { levels, labels }
}
