<script setup lang="ts">
/** "My CV" page of the consultant: master CV form, save, confirmation that it is still accurate, full-screen preview of the CV as typed and to whom the CV was shared. */
import { computed, onMounted, ref } from 'vue'
import {
  confirmMasterCv,
  getMasterCv,
  listShares,
  listVersions,
  previewMasterCvDraft,
  saveMasterCv,
} from '@/api/cv/cv.api'
import type { CvContent, MasterCv, Share, VersionSummary } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ConsultantShares from '@/components/ConsultantShares.vue'
import CvContentForm from '@/components/CvContentForm.vue'
import CvPreviewButton from '@/components/CvPreviewButton.vue'
import SkillSummary from '@/components/SkillSummary.vue'
import TrainingSummary from '@/components/TrainingSummary.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useSkillLevels } from '@/composables/useSkillLevels'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'
import { freshestDate, isStale } from '@/services/cv-freshness'
import { localDate } from '@/utils/date'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const consultantId = session.user?.consultant_id ?? ''
const { status, pending, attempt } = useActionStatus()
const today = localDate(new Date())
const { labels } = useSkillLevels()

const form = ref<HTMLFormElement | null>(null)
const content = ref<CvContent | null>(null)
const updatedAt = ref<string | null>(null)
const confirmedAt = ref<string | null>(null)
/** The CV as last loaded or saved, to tell whether the form holds unsaved changes. */
const savedJson = ref('')
const dirty = computed(
  () => content.value !== null && JSON.stringify(content.value) !== savedJson.value,
)
const guard = useUnsavedChanges(() => dirty.value)

/** What happened last to the saved CV, a change or a confirmation, as shown in the header. */
const freshness = computed(() => {
  if (!updatedAt.value) return null
  const date = freshestDate(updatedAt.value, confirmedAt.value)
  if (date === updatedAt.value)
    return {
      kind: 'warning',
      text: `Dernière mise à jour : ${new Date(date).toLocaleString('fr-FR')}`,
    }
  const day = new Date(date).toLocaleDateString('fr-FR')
  return isStale(date, new Date())
    ? { kind: 'warning', text: `Confirmé le ${day}, à revérifier` }
    : { kind: 'success', text: `À jour, confirmé le ${day}` }
})

/** Puts a CV from the server in the form, as the saved state. */
function setSaved(cv: CvContent): void {
  content.value = cv
  savedJson.value = JSON.stringify(cv)
}

/** Shows a master CV read from the server: its content and its dates. */
function show(cv: MasterCv): void {
  setSaved(cv.content)
  updatedAt.value = cv.updated_at
  confirmedAt.value = cv.confirmed_at
}

/** Versions shared at least once, with their shares; `null` until loaded. */
const shared = ref<{ version: VersionSummary; shares: Share[] }[] | null>(null)

/** Shares of every version of the CV, keeping the versions shared at least once. */
async function loadShares(): Promise<void> {
  const versions = await listVersions(consultantId)
  const all = await Promise.all(
    versions.map(async (version) => ({ version, shares: await listShares(version.id) })),
  )
  shared.value = all.filter(({ shares }) => shares.length > 0)
}

/** Loads the master CV, then to whom it was shared. */
async function load(): Promise<void> {
  await attempt(async () => {
    show(await getMasterCv(consultantId))
  })
  // Apart, and only after the CV: the CV stays editable even if the shares cannot be read, and a
  // loading error of the CV is not replaced by the one of the shares.
  if (content.value) await attempt(loadShares)
}

/** Saves the master CV. */
async function save(): Promise<void> {
  if (!content.value) return
  const cv = content.value
  await attempt(async () => {
    show(await saveMasterCv(consultantId, cv))
  }, 'CV enregistré.')
}

/** Shows the master CV as it is now on the server, unless something was typed meanwhile. */
async function showCurrent(): Promise<void> {
  if (dirty.value) return
  const cv = await getMasterCv(consultantId)
  // Checked again: the form stays editable while the CV is being read.
  if (!dirty.value) show(cv)
}

/** Declares the saved CV still accurate, or shows it again if it was changed elsewhere. */
async function confirm(): Promise<void> {
  const read = updatedAt.value
  if (!read) return
  await attempt(async () => {
    try {
      confirmedAt.value = (await confirmMasterCv(consultantId, read)).confirmed_at
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CV_CONFLICT') await showCurrent()
      throw error
    }
  }, 'C’est noté : votre CV est à jour.')
}

/** Rendering of the CV as typed, or `null` when a field is invalid or the server refused (the page says why). */
async function loadPreview(): Promise<string | null> {
  const cv = content.value
  // The button is outside the form: without this, an incomplete entry would only fail on the server.
  if (!cv || !form.value?.reportValidity()) return null
  let html: string | null = null
  await attempt(async () => {
    html = await previewMasterCvDraft(consultantId, cv)
  })
  return html
}

onMounted(load)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Espace consultant</p>
        <h1>Mon CV</h1>
        <p class="page-header__subtitle">
          CV maître — la source de toutes les versions envoyées aux clients
        </p>
      </div>
      <div class="actions">
        <span v-if="freshness" :class="`badge badge--${freshness.kind}`">
          {{ freshness.text }}
        </span>
        <!-- Disabled rather than removed while editing, so the header does not reflow as you type. -->
        <button
          v-if="content"
          class="btn"
          type="button"
          :disabled="pending || dirty"
          @click="confirm"
        >
          Mon CV est à jour
        </button>
        <CvPreviewButton
          v-if="content"
          label="Prévisualiser en HTML"
          title="Aperçu de mon CV"
          :load="loadPreview"
        />
        <button
          class="btn btn--primary"
          type="submit"
          form="master-cv"
          :disabled="pending || !content"
        >
          Enregistrer
        </button>
      </div>
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <form v-if="content" id="master-cv" ref="form" class="cv-columns" @submit.prevent="save">
      <CvContentForm v-model="content">
        <template #skills>
          <SkillSummary :skills="content.skills" :labels="labels" />
        </template>
        <template #training>
          <TrainingSummary :content="content" :today="today" />
        </template>
      </CvContentForm>
    </form>
    <ConsultantShares v-if="shared" :versions="shared" />
    <ConfirmDialog
      :open="guard.asking.value"
      title="Quitter sans enregistrer ?"
      confirm-label="Quitter sans enregistrer"
      cancel-label="Rester sur la page"
      @confirm="guard.leave"
      @cancel="guard.stay"
    >
      Vos modifications du CV ne sont pas enregistrées : elles seront perdues si vous quittez cette
      page.
    </ConfirmDialog>
  </section>
</template>

<style scoped lang="scss">
// Main column next to a narrower side column; stacked on small screens.
.cv-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
  gap: 1rem;
  align-items: start;

  @media (width <= 64rem) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
