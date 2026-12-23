<script setup lang="ts">
/** Window that adds or changes a language of the CV; the parent saves it. */
import { computed, ref, watch } from 'vue'
import { CircleMinus, Save, Undo2 } from '@lucide/vue'
import { CEFR_LEVELS } from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { CEFR_WORDS, languageChoices } from '@/services/languages'

/** Language of a CV. */
type Language = CvContent['languages'][number]

const props = defineProps<{
  /** Language to type, its code empty for a new one; `null` while the window is closed. */
  entry: Language | null
  /** Codes of the languages the CV already has. */
  taken: string[]
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: [entry: Language]; remove: []; close: [] }>()

const draft = ref<Language>({ code: '', level: 'B2' })
watch(
  () => props.entry,
  (entry) => {
    if (entry) draft.value = { ...entry }
  },
  { immediate: true },
)

const editing = computed(() => !!props.entry?.code)
const choices = computed(() => languageChoices(props.taken, props.entry?.code || undefined))
</script>

<template>
  <ModalDialog
    :open="entry !== null"
    :title="editing ? 'Modifier une langue' : 'Ajouter une langue'"
    @close="emit('close')"
  >
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form id="language-form" @submit.prevent="emit('save', draft)">
      <div class="field">
        <label for="language-code">Langue</label>
        <select id="language-code" v-model="draft.code" required>
          <option value="">Choisissez une langue</option>
          <option v-for="{ code, name } in choices" :key="code" :value="code">{{ name }}</option>
        </select>
      </div>
      <div class="field">
        <label for="language-level">Niveau</label>
        <select id="language-level" v-model="draft.level">
          <option v-for="level in CEFR_LEVELS" :key="level" :value="level">
            {{ level }}, {{ CEFR_WORDS[level] }}
          </option>
        </select>
      </div>
      <button
        v-if="editing"
        type="button"
        class="btn btn--danger btn--small"
        @click="emit('remove')"
      >
        <CircleMinus aria-hidden="true" :size="16" />Retirer de mon CV
      </button>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button
        type="submit"
        form="language-form"
        class="btn btn--primary"
        :disabled="pending || !draft.code"
      >
        <Save aria-hidden="true" :size="16" />Enregistrer
      </button>
    </template>
  </ModalDialog>
</template>
