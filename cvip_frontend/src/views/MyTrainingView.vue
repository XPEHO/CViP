<script setup lang="ts">
/** « Formations et langues » of the consultant: degrees, certifications and languages of the master CV, each change saved at once. */
import { computed, ref } from 'vue'
import { CircleMinus, Pencil, Plus } from '@lucide/vue'
import type { CvContent } from '@/api/cv/cv.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvPage from '@/components/CvPage.vue'
import LanguageDialog from '@/components/LanguageDialog.vue'
import TrainingDialog from '@/components/TrainingDialog.vue'
import { useCvDraft } from '@/composables/useCvDraft'
import { useAsked } from '@/composables/useAsked'
import { useToast } from '@/composables/useToast'
import { isExpired, isExpiringSoon } from '@/services/certification'
import { CEFR_WORDS } from '@/services/languages'
import { putAt, removeAt } from '@/services/list'
import { draftOf, emptyDraft, trainingRows, withDraft, withoutEntry } from '@/services/training'
import type { TrainingDraft, TrainingKind, TrainingRef } from '@/services/training'
import { languageName } from '@/services/version-diff'
import { formatDate, localDate } from '@/utils/date'

/** Language of a CV. */
type Language = CvContent['languages'][number]

/** Line of a list: what it is, what says it apart, and the badge of a certification to watch. */
interface Row {
  key: string
  title: string
  detail: string
  badge?: string
  open: () => void
}

/** Window open over the page. */
type Open =
  | { window: 'training'; entry: TrainingDraft; ref: TrainingRef | null }
  | { window: 'language'; entry: Language; index: number | null }

const cv = useCvDraft()
const toast = useToast()
const today = localDate(new Date())
const open = ref<Open | null>(null)
/** Removal asked: what goes, the words that name it, and the CV without it. */
const removing = ref<{
  name: string
  thing: string
  button: string
  without: (content: CvContent) => CvContent
} | null>(null)

/** Opens the window of a degree or a certification, a new one without `ref`. */
function editTraining(kind: TrainingKind, ref: TrainingRef | null = null): void {
  const content = cv.draft.value
  if (!content) return
  cv.status.value = null
  const entry = ref ? draftOf(content, ref) : emptyDraft(kind)
  open.value = { window: 'training', entry, ref }
}

/** Opens the window of a language, a new one without `index`. */
function editLanguage(index: number | null = null): void {
  cv.status.value = null
  const current = index === null ? undefined : cv.draft.value?.languages[index]
  open.value = { window: 'language', entry: current ?? { code: '', level: 'B2' }, index }
}

useAsked(
  (what) => what === 'certification' && editTraining('certification'),
  () => cv.draft.value !== null,
)

/** What a certification says of its dates. */
function certificationDates(obtained: string | null, expires: string | null): string[] {
  const end = expires && isExpired(expires, today) ? 'expirée le' : 'valable jusqu’au'
  return [
    obtained ? `obtenue le ${formatDate(obtained)}` : '',
    expires ? `${end} ${formatDate(expires)}` : '',
  ]
}

/** Degrees or certifications, the latest first. */
function trainingOf(kind: TrainingKind): Row[] {
  const content = cv.draft.value
  if (!content) return []
  return trainingRows(content)
    .filter((row) => row.ref.kind === kind)
    .map(({ ref }): Row => {
      const entry = draftOf(content, ref)
      const dates =
        kind === 'degree'
          ? [entry.year === null ? '' : String(entry.year)]
          : certificationDates(entry.obtained_on, entry.expires_on)
      const expired = isExpired(entry.expires_on, today)
      const soon = isExpiringSoon(entry.expires_on, today)
      return {
        key: `${kind}-${ref.index}`,
        title: entry.title,
        detail: [entry.organization, ...dates].filter(Boolean).join(', '),
        ...(expired || soon ? { badge: expired ? 'Expirée' : 'Expire bientôt' } : {}),
        open: () => editTraining(kind, ref),
      }
    })
}

/** The three lists of the page. */
const lists = computed(() => [
  {
    title: 'Diplômes',
    add: 'Ajouter un diplôme',
    open: () => editTraining('degree'),
    rows: trainingOf('degree'),
  },
  {
    title: 'Certifications et formations continues',
    add: 'Ajouter une certification',
    open: () => editTraining('certification'),
    rows: trainingOf('certification'),
  },
  {
    title: 'Langues',
    add: 'Ajouter une langue',
    open: () => editLanguage(),
    rows: (cv.draft.value?.languages ?? []).map(({ code, level }, index): Row => ({
      key: code,
      title: languageName(code),
      detail: `${level}, ${CEFR_WORDS[level]}`,
      open: () => editLanguage(index),
    })),
  },
])

/** Saves a change; `done` says it, with « Annuler ». The window stays on a refusal other than a stale CV. */
async function save(next: CvContent, done: string): Promise<void> {
  // The message on screen would undo this change instead of its own.
  toast.dismiss()
  const saved = await cv.apply(next)
  if (saved) toast.show(done, cv.stepBack)
  // A stale CV was read again: what the window pointed at may have moved.
  if (saved || cv.status.value?.code === 'CV_CONFLICT') open.value = null
}

/** Saves the degree or certification of the window. */
function saveTraining(entry: TrainingDraft): void {
  const content = cv.draft.value
  if (content && open.value?.window === 'training')
    void save(withDraft(content, entry, open.value.ref), 'Enregistré')
}

/** Saves the language of the window. */
function saveLanguage(entry: Language): void {
  const content = cv.draft.value
  if (content && open.value?.window === 'language') {
    const languages = putAt(content.languages, entry, open.value.index)
    void save({ ...content, languages }, 'Enregistré')
  }
}

/** Asks before removing the entry of the window, which closes. */
function ask(): void {
  const current = open.value
  if (current?.window === 'language') {
    const { entry, index } = current
    if (index === null) return
    removing.value = {
      name: languageName(entry.code),
      thing: 'cette langue',
      button: 'la langue',
      without: (content) => ({ ...content, languages: removeAt(content.languages, index) }),
    }
  } else if (current?.ref) {
    const { entry, ref: place } = current
    const degree = entry.kind === 'degree'
    removing.value = {
      name: entry.title,
      thing: degree ? 'ce diplôme' : 'cette certification',
      button: degree ? 'le diplôme' : 'la certification',
      without: (content) => withoutEntry(content, place),
    }
  }
  open.value = null
}

/** Takes the entry confirmed out of the CV. */
async function remove(): Promise<void> {
  const what = removing.value
  const content = cv.draft.value
  removing.value = null
  if (what && content) await save(what.without(content), `${what.name} : retiré de votre CV`)
}

/** Refusal of the server, shown in the window it came from. */
const error = computed(() => (cv.status.value?.kind === 'error' ? cv.status.value.text : null))
</script>

<template>
  <CvPage
    title="Formations et langues"
    subtitle="Diplômes, certifications et langues parlées."
    :cv="cv"
    immediate
  >
    <section v-for="list in lists" :key="list.title" class="card training">
      <div class="training__head">
        <h2>{{ list.title }}</h2>
        <button type="button" class="btn" @click="list.open">
          <Plus aria-hidden="true" :size="14" />{{ list.add }}
        </button>
      </div>
      <p v-if="list.rows.length === 0" class="empty">Rien pour l’instant.</p>
      <ul v-else>
        <li v-for="row in list.rows" :key="row.key">
          <span class="training__text">
            <b>{{ row.title }}</b>
            <span class="entry-detail">{{ row.detail }}</span>
          </span>
          <span v-if="row.badge" class="badge badge--warning">{{ row.badge }}</span>
          <button
            type="button"
            class="btn btn--quiet"
            :aria-label="`Modifier « ${row.title} »`"
            @click="row.open"
          >
            <Pencil aria-hidden="true" :size="16" />Modifier
          </button>
        </li>
      </ul>
    </section>
  </CvPage>
  <TrainingDialog
    :entry="open?.window === 'training' ? open.entry : null"
    :editing="open?.window === 'training' && open.ref !== null"
    :pending="cv.pending.value"
    :error="error"
    @save="saveTraining"
    @remove="ask"
    @close="open = null"
  />
  <LanguageDialog
    :entry="open?.window === 'language' ? open.entry : null"
    :taken="cv.draft.value?.languages.map((language) => language.code) ?? []"
    :pending="cv.pending.value"
    :error="error"
    @save="saveLanguage"
    @remove="ask"
    @close="open = null"
  />
  <ConfirmDialog
    :open="removing !== null"
    :title="`Retirer ${removing?.thing} ?`"
    :confirm-label="`Retirer ${removing?.button}`"
    :confirm-icon="CircleMinus"
    @confirm="remove"
    @cancel="removing = null"
  >
    <p>
      <b>{{ removing?.name }}</b> quitte votre CV.
    </p>
  </ConfirmDialog>
</template>

<style scoped lang="scss">
// The rows run from one edge of the card to the other.
.training {
  padding: 0;

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0.875rem 1rem 0.625rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
    }
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.75rem 1rem;
  }

  li + li {
    border-top: 1px solid var(--color-border-soft);
  }

  &__text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
}
</style>
