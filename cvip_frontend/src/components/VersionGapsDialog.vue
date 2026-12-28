<script setup lang="ts">
/** Window of the differences with the master CV: each one shown, then taken or refused. */
import { computed } from 'vue'
import { Check, FileInput, X } from '@lucide/vue'
import type { DiffSection } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'
import VersionGap from '@/components/VersionGap.vue'
import { gapText } from '@/services/version-diff'

const props = defineProps<{
  open: boolean
  /** Differences left to decide. */
  sections: DiffSection[]
  /** The differences can only be read: the version no longer changes, or not for this user. */
  readonly?: boolean
  pending?: boolean
  /** What was just done, or what went wrong. */
  message?: { kind: 'error' | 'success'; text: string } | null
}>()
const emit = defineEmits<{ take: [ids: string[]]; keep: [ids: string[]]; close: [] }>()

/** Differences one after the other, each with its words. */
const gaps = computed(() =>
  props.sections.flatMap(({ section, entries }) =>
    entries.map((entry) => ({ ...entry, text: gapText(section, entry) })),
  ),
)

/** Every difference left, for the buttons that decide them all. */
const ids = computed(() => gaps.value.map(({ id }) => id))
</script>

<template>
  <ModalDialog :open="open" title="Écarts avec le CV maître" @close="emit('close')">
    <p v-if="readonly">Ce que le CV maître a changé depuis cette version.</p>
    <p v-else>
      Choisissez ce que cette version reprend. L’ordre que vous avez choisi ne change pas.
    </p>
    <output v-if="message" :class="`message message--${message.kind}`">{{ message.text }}</output>
    <ul class="gaps">
      <li v-for="gap in gaps" :key="gap.id">
        <VersionGap
          :gap="gap"
          :text="gap.text"
          :readonly="readonly"
          :pending="pending"
          @take="emit('take', [gap.id])"
          @keep="emit('keep', [gap.id])"
        />
      </li>
    </ul>
    <template #actions>
      <button type="button" class="btn" data-autofocus @click="emit('close')">
        <X aria-hidden="true" :size="16" />Fermer
      </button>
      <template v-if="!readonly && gaps.length > 1">
        <button type="button" class="btn" :disabled="pending" @click="emit('keep', ids)">
          <Check aria-hidden="true" :size="16" />Garder ma version partout
        </button>
        <button
          type="button"
          class="btn btn--primary"
          :disabled="pending"
          @click="emit('take', ids)"
        >
          <FileInput aria-hidden="true" :size="16" />Reprendre tout
        </button>
      </template>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.gaps {
  display: grid;
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
