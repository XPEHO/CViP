<script setup lang="ts">
/** « Mon CV » of the consultant: the CV as the client reads it, each part leading to its page, what is left to fill, its confirmation and its PDF. */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Check, Download, RefreshCw } from '@lucide/vue'
import { ApiError } from '@/api/core/api-error'
import { confirmMasterCv, masterCvPdf, previewMasterCv } from '@/api/cv/cv.api'
import CvCompletion from '@/components/CvCompletion.vue'
import CvPage from '@/components/CvPage.vue'
import CvSheet from '@/components/CvSheet.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useCvDraft } from '@/composables/useCvDraft'
import { useStaleDelay } from '@/composables/useStaleDelay'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { completionOf } from '@/services/cv-completion'
import { freshestDate, freshnessText, isStale } from '@/services/cv-freshness'
import { experiencesOf } from '@/services/version-draft'
import type { EditorSection } from '@/services/version-draft'
import { useSessionStore } from '@/stores/session'
import { localDate } from '@/utils/date'
import { downloadFile } from '@/utils/download'
import { errorMessage } from '@/utils/errors/error-message'

const router = useRouter()
const cv = useCvDraft()
const toast = useToast()
const consultantId = useSessionStore().user?.consultant_id ?? ''
const { status, pending, attempt } = useActionStatus()
const now = new Date()
const today = localDate(now)
const staleDays = useStaleDelay()

/** Date of what happened last to the saved CV, a change or a confirmation. */
const freshAt = computed(() => {
  const stored = cv.stored.value
  return stored ? freshestDate(stored.updated_at, stored.confirmed_at) : null
})
/** Whether the CV was declared still accurate today. */
const confirmedToday = computed(
  () =>
    freshAt.value !== null &&
    freshAt.value === cv.stored.value?.confirmed_at &&
    localDate(new Date(freshAt.value)) === today,
)
const subtitle = computed(() => {
  const stored = cv.stored.value
  if (!stored || !freshAt.value) return ''
  if (confirmedToday.value) return 'Confirmé à jour aujourd’hui.'
  const { updated_at, confirmed_at } = stored
  const age = `${freshnessText(updated_at, confirmed_at, now, 'Dernière mise à jour')}.`
  return isStale(freshAt.value, now, staleDays.value)
    ? `${age} Au-delà de ${staleDays.value} jours, il est signalé comme à mettre à jour.`
    : age
})
const parts = computed(() => (cv.draft.value ? completionOf(cv.draft.value, today) : []))

/** The saved CV as a page, asked again when it is read changed. */
const html = ref<string | null>(null)
/** Why the last rendering failed, `null` when it did not. */
const failure = ref<string | null>(null)

/** Asks for the rendering of the saved CV. */
async function draw(): Promise<void> {
  failure.value = null
  try {
    html.value = await previewMasterCv(consultantId)
  } catch (error) {
    failure.value = errorMessage(error)
  }
}

watch(
  () => cv.stored.value?.updated_at,
  (updatedAt) => {
    if (updatedAt) void draw()
  },
)

// From the sheet to the page of each part.

/** Page where each section of the CV is filled. */
const PAGES: Record<EditorSection, RouteName> = {
  heading: RouteName.MyProfile,
  aiExpertise: RouteName.MyProfile,
  sectors: RouteName.MyProfile,
  interests: RouteName.MyProfile,
  experience: RouteName.MyCareer,
  skills: RouteName.MySkills,
  training: RouteName.MyTraining,
}

/** Goes to the page of a section of the sheet. */
function pick(section: EditorSection): void {
  const hash = section === 'aiExpertise' ? '#ai-expertise' : ''
  router.push({ name: PAGES[section], hash })
}

/** Goes to the experience shown this many cards down the sheet, which lists the missions first. */
function pickExperience(rank: number): void {
  const experiences = cv.draft.value?.experiences ?? []
  const found = (['mission', 'previous'] as const).flatMap((kind) =>
    experiencesOf(experiences, kind),
  )[rank]
  if (found) router.push({ name: RouteName.MyCareer, query: { experience: String(found.index) } })
}

/** Declares the saved CV still accurate, or reads it again if it was changed elsewhere. */
async function confirm(): Promise<void> {
  const stored = cv.stored.value
  if (!stored) return
  await attempt(async () => {
    try {
      const { confirmed_at } = await confirmMasterCv(consultantId, stored.updated_at)
      cv.stored.value = { ...stored, confirmed_at }
      toast.show('Merci. La date de votre CV est celle d’aujourd’hui.')
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CV_CONFLICT') await cv.reload()
      throw error
    }
  })
}

/** Whether the PDF is being made: it is not asked twice. */
const downloading = ref(false)

/** Downloads the PDF of the CV. */
async function download(): Promise<void> {
  downloading.value = true
  await attempt(async () => {
    const { blob, name } = await masterCvPdf(consultantId)
    downloadFile(blob, name ?? 'CV.pdf')
  })
  downloading.value = false
}
</script>

<template>
  <CvPage title="Mon CV" :subtitle="subtitle" :cv="cv" immediate>
    <template #actions>
      <button
        v-if="cv.draft.value"
        type="button"
        class="btn my-cv__action"
        :disabled="downloading"
        @click="download"
      >
        <Download aria-hidden="true" :size="16" />Télécharger le PDF
      </button>
      <button
        v-if="cv.draft.value && !confirmedToday"
        type="button"
        class="btn btn--primary my-cv__action"
        :disabled="pending"
        @click="confirm"
      >
        <Check aria-hidden="true" :size="16" />Mon CV est à jour
      </button>
    </template>
    <template #default>
      <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
      <div v-if="failure" class="alert my-cv__failure" role="alert">
        {{ failure }}
        <button type="button" class="btn btn--small" @click="draw">
          <RefreshCw aria-hidden="true" :size="16" />Réessayer
        </button>
      </div>
      <div class="my-cv">
        <CvCompletion :parts="parts" />
        <CvSheet
          :html="html"
          title="Mon CV"
          clickable
          by-experience
          @pick="pick"
          @experience="pickExperience"
        />
      </div>
    </template>
  </CvPage>
</template>

<style scoped lang="scss">
.my-cv__failure .btn {
  margin-left: 0.5rem;
}

// « Compléter mon CV » comes first in the page: above the sheet on a narrow screen, on its right on a wide one.
.my-cv {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
  align-items: start;

  @media (width > 67.5rem) {
    grid-template-columns: minmax(0, 1fr) 20.625rem;

    > * {
      grid-row: 1;
      grid-column: 1;
    }

    // It follows the sheet.
    > aside {
      position: sticky;
      top: 1rem;
      grid-column: 2;
    }
  }
}

// Narrower, so the two actions stay on one line on a phone.
.my-cv__action {
  @media (width <= 40rem) {
    padding-inline: 0.625rem;
  }
}
</style>
