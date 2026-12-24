<script setup lang="ts">
/** Frame of a page that changes the master CV: its title, « Enregistrer » when it has one, the notice of a CV changed elsewhere and the shortcuts. */
import { RefreshCw } from '@lucide/vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import type { CvContent } from '@/api/cv/cv.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvSaveBar from '@/components/CvSaveBar.vue'
import UnsavedChangesDialog from '@/components/UnsavedChangesDialog.vue'
import type { useCvDraft } from '@/composables/useCvDraft'
import { useDraftShortcuts } from '@/composables/useDraftShortcuts'
import { useToast } from '@/composables/useToast'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'
import { RUBRIC_LABELS } from '@/services/cv-merge'

const props = defineProps<{
  title: string
  subtitle: string
  /** Draft the page changes, loaded when the frame appears. */
  cv: ReturnType<typeof useCvDraft>
  /** No « Enregistrer »: each gesture is saved at once, or the page changes nothing. */
  immediate?: boolean
  /** Shows the entry to correct, when the page keeps it folded, before the fields are checked. */
  reveal?: () => unknown
  /** What the page saves apart from the CV, under the same « Enregistrer ». */
  also?: { dirty: boolean; save: () => Promise<boolean>; revert: () => void }
}>()
defineSlots<{
  default: (slot: { content: CvContent }) => unknown
  actions?: () => unknown
}>()

const toast = useToast()
const form = ref<HTMLFormElement | null>(null)
const reverting = ref(false)
/** Rubrics changed here and elsewhere, after a reload. */
const clashes = ref<string[]>([])

const dirty = computed(() => props.cv.dirty.value || !!props.also?.dirty)

onMounted(() => props.cv.load())

/** Keeps the form of the page; a page saved gesture by gesture has none. */
function keepForm(element: unknown): void {
  form.value = element instanceof HTMLFormElement ? element : null
}

/** Saves what is typed once the fields are valid; returns whether it is saved. */
async function save(): Promise<boolean> {
  // First: it may add what is still being typed to the draft, and show a folded entry to correct.
  await props.reveal?.()
  await nextTick()
  if (!dirty.value) return true
  if (form.value && !form.value.reportValidity()) return false
  if (props.cv.dirty.value && !(await props.cv.save())) return false
  if (props.also?.dirty && !(await props.also.save())) return false
  clashes.value = []
  toast.show('CV enregistré')
  return true
}

/** Reads the CV again, keeping what was typed. */
async function reload(): Promise<void> {
  clashes.value = (await props.cv.reload()).map((rubric) => RUBRIC_LABELS[rubric])
}

/** Drops what was typed since the last save. */
function revert(): void {
  reverting.value = false
  clashes.value = []
  props.cv.revert()
  props.also?.revert()
  toast.show('Modifications annulées')
}

const guard = useUnsavedChanges(() => !props.immediate && dirty.value)

/** Saves ahead of leaving the page. */
async function saveAndLeave(): Promise<void> {
  await props.reveal?.()
  await nextTick()
  await guard.saveAndLeave(save, form.value)
}

useDraftShortcuts({
  enabled: () => props.cv.draft.value !== null && !document.querySelector('dialog[open]'),
  save: () => (props.immediate ? undefined : save()),
  // The message on screen would undo another change than this one.
  undo: () => {
    toast.dismiss()
    return props.immediate ? props.cv.stepBack() : props.cv.undo()
  },
  redo: () => {
    toast.dismiss()
    return props.immediate ? props.cv.stepForth() : props.cv.redo()
  },
})
</script>

<template>
  <section class="page">
    <component :is="immediate ? 'div' : 'form'" :ref="keepForm" novalidate @submit.prevent="save">
      <header class="page-header">
        <div>
          <h1>{{ title }}</h1>
          <p class="page-header__subtitle">{{ subtitle }}</p>
        </div>
        <div class="actions">
          <slot name="actions" />
          <CvSaveBar
            v-if="!immediate && cv.draft.value"
            :dirty="dirty"
            :pending="cv.pending.value"
            @revert="reverting = true"
          />
        </div>
      </header>
      <div v-if="cv.conflict.value" class="alert" role="alert">
        Le CV a été modifié ailleurs. Rechargez pour voir la dernière version.
        <button type="button" class="btn btn--warning btn--small" @click="reload">
          <RefreshCw aria-hidden="true" :size="16" />Recharger
        </button>
      </div>
      <template v-else>
        <output v-if="clashes.length" class="alert">
          Modifié aussi ailleurs : {{ clashes.join(', ') }}. Votre saisie est gardée, « Enregistrer
          » l’écrira à la place.
        </output>
        <output v-if="cv.status.value" :class="`message message--${cv.status.value.kind}`">{{
          cv.status.value.text
        }}</output>
      </template>
      <slot v-if="cv.draft.value" :content="cv.draft.value" />
    </component>
    <ConfirmDialog
      :open="reverting"
      title="Annuler vos modifications ?"
      confirm-label="Annuler mes modifications"
      @confirm="revert"
      @cancel="reverting = false"
    >
      <p>Ce que vous avez tapé depuis le dernier enregistrement sera perdu.</p>
    </ConfirmDialog>
    <UnsavedChangesDialog
      :open="guard.asking.value"
      :pending="cv.pending.value"
      @stay="guard.stay"
      @leave="guard.leave"
      @save="saveAndLeave"
    />
  </section>
</template>

<style scoped lang="scss">
.alert .btn {
  margin-left: 0.5rem;
}
</style>
