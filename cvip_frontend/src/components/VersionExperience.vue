<script setup lang="ts">
/** Experience of a version: shown or hidden, moved by its handle, and given a text of its own once asked. */
import { computed, ref } from 'vue'
import { PenLine } from '@lucide/vue'
import type { CvExperience } from '@/api/cv/cv.api'
import RichTextField from '@/components/RichTextField.vue'
import SortGrip from '@/components/SortGrip.vue'
import { monthPeriodText } from '@/services/period'
import { contractWords, experienceLabel, experienceName } from '@/services/career'

const props = defineProps<{
  experience: CvExperience
  /** Position in its block, for the handle. */
  index: number
  /** Id of its text field. */
  fieldId: string
}>()
const emit = defineEmits<{ toggle: []; rewrite: [description: string] }>()

const rewriting = ref(false)
/** What names the experience in its buttons: its job title when the client is not mentioned. */
const label = computed(() => experienceLabel(props.experience))
</script>

<template>
  <div class="experience item-box">
    <SortGrip :label="label" :index="index" />
    <input
      type="checkbox"
      :checked="!experience.hidden"
      :aria-label="`Afficher ${label}`"
      @change="emit('toggle')"
    />
    <div class="experience__text">
      <strong>{{ experienceName(experience) }}</strong>
      <span class="entry-detail">
        {{ monthPeriodText(experience.start_date, experience.end_date)
        }}{{ contractWords(experience.contract) }}
      </span>
    </div>
    <button
      v-if="!experience.hidden"
      type="button"
      class="btn btn--quiet"
      :aria-expanded="rewriting"
      :aria-label="`${rewriting ? 'Fermer' : 'Réécrire'} ${label}`"
      @click="rewriting = !rewriting"
    >
      <template v-if="rewriting">Fermer</template>
      <template v-else><PenLine aria-hidden="true" :size="16" />Réécrire</template>
    </button>
    <RichTextField
      v-if="rewriting && !experience.hidden"
      :id="fieldId"
      class="experience__field"
      label="Texte pour cette version"
      hint="Le CV maître garde son propre texte."
      :rows="5"
      :model-value="experience.description"
      @update:model-value="emit('rewrite', $event)"
    />
  </div>
</template>

<style scoped lang="scss">
.experience {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.625rem;

  [data-sort-grip] {
    margin-left: -0.4375rem;
  }

  input[type='checkbox'] {
    flex: none;
    margin: 0;
  }

  &__text {
    flex: 1 1 8rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  &__field {
    flex: 1 0 100%;
    min-width: 0;
    margin: 0;
  }
}
</style>
