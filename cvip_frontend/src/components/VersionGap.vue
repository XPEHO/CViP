<script setup lang="ts">
/** Difference with the master CV: what it changed, and the buttons that take it or keep the version as it is. */
import { FileInput, Check } from '@lucide/vue'
import type { DiffChange, DiffEntry, DiffField } from '@/api/cv/cv.api'
import MarkdownText from '@/components/MarkdownText.vue'
import { DIFF_FIELD_LABELS, DIFF_KIND_LABELS, diffValue } from '@/services/version-diff'
import type { gapText } from '@/services/version-diff'

defineProps<{
  gap: DiffEntry
  text: ReturnType<typeof gapText>
  readonly?: boolean
  pending?: boolean
}>()
const emit = defineEmits<{ take: []; keep: [] }>()

/** Badge of each kind of difference; its word says the kind, never the colour alone. */
const BADGES = { added: 'badge--success', modified: 'badge--warning', removed: 'badge--danger' }

/** Fields typed in limited Markdown: long texts, which their difference already names. */
const TEXTS: ReadonlySet<DiffField> = new Set([
  'summary',
  'aiExpertise',
  'interests',
  'description',
])

/** The two sides of a changed field. */
const sidesOf = ({ field, before, after }: DiffChange) => [
  { title: 'Dans cette version', text: diffValue(field, before) },
  { title: 'Dans le CV maître', text: diffValue(field, after) },
]
</script>

<template>
  <div class="gap item-box">
    <div class="gap__head">
      <h3>{{ text.title }}</h3>
      <span :class="['badge', BADGES[gap.kind]]">{{ DIFF_KIND_LABELS[gap.kind] }}</span>
    </div>
    <p v-if="text.detail">{{ text.detail }}</p>
    <template v-for="change in gap.changes" :key="change.field">
      <p v-if="(gap.changes?.length ?? 0) > 1 || !TEXTS.has(change.field)">
        <strong>{{ DIFF_FIELD_LABELS[change.field] }}</strong>
      </p>
      <div v-for="side in sidesOf(change)" :key="side.title">
        <p class="hint">{{ side.title }}</p>
        <MarkdownText v-if="TEXTS.has(change.field)" :text="side.text" />
        <p v-else>{{ side.text }}</p>
      </div>
    </template>
    <div v-if="!readonly" class="actions">
      <button
        type="button"
        class="btn btn--primary"
        :disabled="pending"
        :aria-label="`Reprendre, ${text.subject}`"
        @click="emit('take')"
      >
        <FileInput aria-hidden="true" :size="16" />Reprendre
      </button>
      <button
        type="button"
        class="btn"
        :disabled="pending"
        :aria-label="`Garder ma version, ${text.subject}`"
        @click="emit('keep')"
      >
        <Check aria-hidden="true" :size="16" />Garder ma version
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.gap {
  display: grid;
  gap: 0.5rem;
  overflow-wrap: anywhere;

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
  }

  p {
    margin: 0;
  }

  .actions {
    gap: 0.625rem;
  }
}
</style>
