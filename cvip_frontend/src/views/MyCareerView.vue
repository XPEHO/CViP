<script setup lang="ts">
/** « Parcours » of the consultant: the missions for XPEHO and the previous experiences of the master CV, typed and put in order. */
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Trash2, ArrowUpDown, Plus } from '@lucide/vue'
import type { CvExperience, ExperienceKind } from '@/api/cv/cv.api'
import CareerExperience from '@/components/CareerExperience.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvPage from '@/components/CvPage.vue'
import SortableList from '@/components/SortableList.vue'
import { useCvDraft } from '@/composables/useCvDraft'
import { useToast } from '@/composables/useToast'
import {
  isBlank,
  isSortedByDate,
  keepKeys,
  moveWithinKind,
  newExperience,
  sortByDate,
  storedOpen,
} from '@/services/career'
import type { KeyedExperience } from '@/services/career'
import { scrollToElement } from '@/utils/scroll'

/** The two blocks, as on the CV. */
const BLOCKS: { kind: ExperienceKind; title: string; text: string; add: string }[] = [
  {
    kind: 'mission',
    title: 'Missions XPEHO',
    text: 'Vos missions chez les clients depuis votre arrivée chez XPEHO. Décrivez ce que vous y avez fait.',
    add: 'Ajouter une mission',
  },
  {
    kind: 'previous',
    title: 'Expériences antérieures',
    text: 'Postes, alternances et stages, avant XPEHO. À vous de les saisir.',
    add: 'Ajouter une expérience',
  },
]

const cv = useCvDraft()
const toast = useToast()
const route = useRoute()
const cards = useTemplateRef<InstanceType<typeof CareerExperience>[]>('cards')

let count = 0
/** Experiences of the draft, each with a key that stays its own while it is changed. */
const entries = shallowRef<KeyedExperience[]>([])
watch(
  () => cv.draft.value?.experiences,
  (experiences) => {
    entries.value = keepKeys(entries.value, experiences ?? [], () => `e${++count}`)
  },
  { flush: 'sync' },
)
const openKey = ref<string | null>(null)
/** Key of the experience to remove, once confirmed. */
const removing = ref<string | null>(null)

const blocks = computed(() =>
  BLOCKS.map((block) => ({
    ...block,
    entries: entries.value.filter(({ experience }) => experience.kind === block.kind),
  })),
)
const sorted = computed(() => isSortedByDate(cv.draft.value?.experiences ?? []))

/** Experiences the server accepts without an end date. */
const accepted = computed(() =>
  storedOpen(cv.draft.value?.experiences ?? [], cv.stored.value?.content.experiences ?? []),
)
/** Whether the end of a previous experience must be filled: not for one already stored without it. */
const endRequired = (experience: CvExperience): boolean =>
  experience.kind === 'previous' && !accepted.value.has(experience)

/** Whether a field the server asks for is empty. */
const isMissing = (experience: CvExperience): boolean =>
  !experience.title.trim() ||
  !experience.company.trim() ||
  !experience.start_date ||
  (!experience.end_date && endRequired(experience))

// The address may ask for one experience, by its place in the CV.
const asked = watch(entries, async (list) => {
  asked()
  const key = list[Number(route.query.experience ?? Number.NaN)]?.key
  if (!key) return
  openKey.value = key
  await nextTick()
  scrollToElement(document.getElementById(`title-${key}`), 'center')
})

/** Puts a change of the experiences in the draft. */
function edit(experiences: CvExperience[], field = ''): void {
  const content = cv.draft.value
  if (!content) return
  // The message on screen would undo this change instead of its own.
  toast.dismiss()
  cv.edit({ ...content, experiences }, field)
}

/** Adds or moves entries: saved at once, unless something typed is waiting for « Enregistrer ». */
async function restructure(
  experiences: CvExperience[],
  done: string,
  pending = `${done}, pensez à enregistrer`,
): Promise<void> {
  const content = cv.draft.value
  if (!content) return
  if (cv.dirty.value) {
    edit(experiences)
    toast.show(pending, cv.undo)
    return
  }
  toast.dismiss()
  if (await cv.apply({ ...content, experiences })) toast.show(done, cv.stepBack)
}

/** Changes some values of an experience. */
function change(key: string, values: Partial<CvExperience>, field: string): void {
  edit(
    entries.value.map((entry) =>
      entry.key === key ? { ...entry.experience, ...values } : entry.experience,
    ),
    `${key}.${field}`,
  )
}

/** Adds an empty experience at the head of its block and opens it. */
async function add(kind: ExperienceKind): Promise<void> {
  const experiences = [...(cv.draft.value?.experiences ?? [])]
  const first = experiences.findIndex((experience) => experience.kind === kind)
  const at = first === -1 ? experiences.length : first
  experiences.splice(at, 0, newExperience(kind))
  edit(experiences)
  const key = entries.value[at]!.key
  openKey.value = key
  await nextTick()
  document.getElementById(`title-${key}`)?.focus()
}

/** Experience of a key. */
const entryOf = (key: string | null): CvExperience | undefined =>
  entries.value.find((entry) => entry.key === key)?.experience

/** Takes an experience out of the CV. */
async function remove(key: string): Promise<void> {
  const experience = entryOf(key)
  removing.value = null
  if (!experience) return
  const others = entries.value.filter((entry) => entry.key !== key).map((e) => e.experience)
  if (isBlank(experience)) return edit(others)
  const done = `${experience.company || 'Expérience'} supprimée`
  await restructure(others, done)
}

/** Asks before removing an experience that holds something. */
function ask(key: string): void {
  const experience = entryOf(key)
  if (experience && isBlank(experience)) void remove(key)
  else removing.value = key
}

/** Moves an experience within its block. */
const move = (kind: ExperienceKind, from: number, to: number) =>
  restructure(
    moveWithinKind(cv.draft.value?.experiences ?? [], kind, from, to),
    'Ordre enregistré',
    'Ordre changé, pensez à enregistrer',
  )

/** Puts each block back in the order of its dates. */
const sort = () =>
  restructure(sortByDate(cv.draft.value?.experiences ?? []), 'Parcours remis par date')

/** Before a save: adds the skills still being typed, and opens the first experience that lacks something. */
function reveal(): void {
  for (const card of cards.value ?? []) card.commit()
  const lacking = entries.value.find(({ experience }) => isMissing(experience))
  if (lacking) openKey.value = lacking.key
}
</script>

<template>
  <CvPage
    title="Parcours"
    subtitle="Sur votre CV, les missions XPEHO et ce que vous avez fait avant forment deux rubriques."
    :cv="cv"
    :reveal="reveal"
  >
    <div class="hint-bar">
      <p class="hint">Glissez une expérience pour changer l’ordre : votre CV le suit.</p>
      <button v-if="!sorted" type="button" class="btn btn--small" @click="sort">
        <ArrowUpDown aria-hidden="true" :size="16" />Remettre par date
      </button>
    </div>
    <section v-for="block in blocks" :key="block.kind" class="block">
      <div class="block__head">
        <div>
          <h2>
            {{ block.title }} <span class="section-count">{{ block.entries.length }}</span>
          </h2>
          <p>{{ block.text }}</p>
        </div>
        <button type="button" class="btn" @click="add(block.kind)">
          <Plus aria-hidden="true" :size="16" />{{ block.add }}
        </button>
      </div>
      <p v-if="block.entries.length === 0" class="card empty">Rien pour l’instant.</p>
      <SortableList
        class="block__list"
        :items="block.entries"
        :item-key="(entry: KeyedExperience) => entry.key"
        @move="(from, to) => move(block.kind, from, to)"
      >
        <template #default="{ item, index }">
          <CareerExperience
            :id="item.key"
            ref="cards"
            :experience="item.experience"
            :index="index"
            :open="openKey === item.key"
            :end-required="endRequired(item.experience)"
            @toggle="openKey = openKey === item.key ? null : item.key"
            @change="(values, field) => change(item.key, values, field)"
            @remove="ask(item.key)"
          />
        </template>
      </SortableList>
    </section>
  </CvPage>
  <ConfirmDialog
    :open="removing !== null"
    title="Supprimer cette expérience ?"
    confirm-label="Supprimer l’expérience"
    :confirm-icon="Trash2"
    @confirm="remove(removing!)"
    @cancel="removing = null"
  >
    <p>
      <b>{{
        [entryOf(removing)?.title, entryOf(removing)?.company].filter(Boolean).join(', ') ||
        'Cette expérience'
      }}</b>
      et son texte quittent votre CV maître. Les versions déjà créées ne changent pas.
    </p>
  </ConfirmDialog>
</template>

<style scoped lang="scss">
.block {
  margin-top: 1.5rem;

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.75rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
    }

    p {
      margin: 0.125rem 0 0;
    }
  }

  &__list {
    display: grid;
    gap: 0.625rem;
  }
}
</style>
