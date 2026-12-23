<script setup lang="ts">
/** Sections of a version, one open at a time: title and summary first, then the ones that change place, are hidden or are given a text. */
import { computed, nextTick, ref, watch } from 'vue'
import RichTextField from '@/components/RichTextField.vue'
import SortableList from '@/components/SortableList.vue'
import VersionExperiences from '@/components/VersionExperiences.vue'
import VersionRubric from '@/components/VersionRubric.vue'
import VersionSkills from '@/components/VersionSkills.vue'
import VersionTraining from '@/components/VersionTraining.vue'
import { splitList } from '@/services/list'
import {
  EDITOR_SECTION_LABELS,
  isSectionShown,
  sectionCount,
  sectionOrder,
  withContent,
  withLayout,
  withMovedSection,
  withToggledPart,
  withToggledSection,
} from '@/services/version-draft'
import type { EditorSection, MovableSection, VersionDraft } from '@/services/version-draft'
import { scrollToElement } from '@/utils/scroll'

const props = defineProps<{ draft: VersionDraft }>()
const open = defineModel<EditorSection | null>('open', { required: true })
const emit = defineEmits<{
  /** The draft changed; `message` says what, when the change may be undone from it, and `field` where, when typing. */
  change: [draft: VersionDraft, message?: string, field?: string]
}>()

const root = ref<HTMLElement | null>(null)
const content = computed(() => props.draft.content)
const layout = computed(() => props.draft.layout)
const order = computed(() => sectionOrder(layout.value))

/** Text of the sectors as typed: the list drops the comma being typed. */
const sectors = ref('')
watch(
  () => content.value.sectors,
  (list) => {
    if (splitList(sectors.value).join() !== list.join()) sectors.value = list.join(', ')
  },
  { immediate: true },
)

/** Hides or shows a section; hiding it says so, for lack of anything left to see. */
function toggle(section: MovableSection): void {
  const hides = isSectionShown(layout.value, section)
  emit(
    'change',
    withToggledSection(props.draft, section),
    hides ? `${EDITOR_SECTION_LABELS[section]} : rubrique masquée` : undefined,
  )
}

/** Changes some values of the content while typing in `field`. */
function type(values: Partial<VersionDraft['content']>, field: string): void {
  emit('change', withContent(props.draft, values), undefined, field)
}

/** Keeps the sectors typed. */
function typeSectors(event: Event): void {
  sectors.value = (event.target as HTMLInputElement).value
  type({ sectors: splitList(sectors.value) }, 'sectors')
}

/** Words beside the title of a section: hidden, or what it holds. */
const stateOf = (section: MovableSection): string =>
  isSectionShown(layout.value, section) ? sectionCount(content.value, section) : 'Masquée'

/** Shows an open section at the top of the panel, the focus on its title. */
async function reveal(section: EditorSection): Promise<void> {
  await nextTick()
  const title = root.value?.querySelector<HTMLElement>(`[data-title="${section}"]`)
  scrollToElement(title?.closest('.rubric'), 'start')
  title?.focus({ preventScroll: true })
}
defineExpose({ reveal })
</script>

<template>
  <div ref="root" class="panel">
    <VersionRubric
      section="heading"
      :index="null"
      :open="open === 'heading'"
      @update:open="open = $event ? 'heading' : null"
    >
      <div class="field">
        <label for="job-title">Titre du CV</label>
        <input
          id="job-title"
          type="text"
          :value="content.job_title"
          @input="type({ job_title: ($event.target as HTMLInputElement).value }, 'title')"
        />
      </div>
      <RichTextField
        id="summary"
        label="Synthèse"
        :rows="4"
        :model-value="content.summary"
        @update:model-value="type({ summary: $event }, 'summary')"
      />
      <label class="check">
        <input
          type="checkbox"
          :checked="!layout.hidden.includes('summary')"
          @change="emit('change', withToggledPart(draft, 'summary'))"
        />
        Afficher la synthèse
      </label>
      <label class="check">
        <input
          type="checkbox"
          :checked="layout.anonymized"
          @change="emit('change', withLayout(draft, { anonymized: !layout.anonymized }))"
        />
        <span>Anonymiser : initiales à la place du nom, sans photo</span>
      </label>
    </VersionRubric>

    <SortableList
      class="panel__list"
      :items="order"
      :item-key="(section: MovableSection) => section"
      @move="(from, to) => emit('change', withMovedSection(draft, from, to))"
    >
      <template #default="{ item: section, index }">
        <VersionRubric
          :section="section"
          :index="index"
          :shown="isSectionShown(layout, section)"
          :state="stateOf(section)"
          :open="open === section && isSectionShown(layout, section)"
          @update:open="open = $event ? section : null"
          @toggle="toggle(section)"
        >
          <VersionSkills
            v-if="section === 'skills'"
            :draft="draft"
            @change="(next, message) => emit('change', next, message)"
          />
          <VersionExperiences
            v-else-if="section === 'experience'"
            :draft="draft"
            @change="(next, message, field) => emit('change', next, message, field)"
          />
          <VersionTraining
            v-else-if="section === 'training'"
            :content="content"
            :layout="layout"
            @toggle="emit('change', withToggledPart(draft, $event))"
          />
          <RichTextField
            v-else-if="section === 'aiExpertise'"
            id="ai-expertise"
            label="Texte"
            :rows="3"
            :model-value="content.ai_expertise"
            @update:model-value="type({ ai_expertise: $event }, 'aiExpertise')"
          />
          <div v-else-if="section === 'sectors'" class="field">
            <label for="sectors">Secteurs affichés</label>
            <input
              id="sectors"
              type="text"
              :value="sectors"
              aria-describedby="sectors-hint"
              @input="typeSectors"
            />
            <span id="sectors-hint" class="hint">Séparez par une virgule.</span>
          </div>
          <RichTextField
            v-else
            id="interests"
            label="Centres d’intérêt"
            :rows="1"
            :model-value="content.interests"
            @update:model-value="type({ interests: $event }, 'interests')"
          />
        </VersionRubric>
      </template>
    </SortableList>
  </div>
</template>

<style scoped lang="scss">
.panel,
.panel__list {
  display: grid;
  gap: 0.5625rem;
}
</style>
