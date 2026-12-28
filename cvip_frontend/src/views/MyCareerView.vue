<script setup lang="ts">
/** « Parcours » of the consultant: the missions for XPEHO and the previous experiences of the master CV, typed and put in order. */
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Trash2, ArrowUpDown, Merge, Plus, Undo2 } from '@lucide/vue'
import { listClientNames } from '@/api/clients/clients.api'
import type { ClientName } from '@/api/clients/clients.api'
import type { CvExperience, ExperienceKind } from '@/api/cv/cv.api'
import CareerExperience from '@/components/CareerExperience.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvPage from '@/components/CvPage.vue'
import MissingMissionDialog from '@/components/MissingMissionDialog.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import SortableList from '@/components/SortableList.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useCvDraft } from '@/composables/useCvDraft'
import { useToast } from '@/composables/useToast'
import {
  clientName,
  experienceName,
  isBlank,
  isSortedByDate,
  keepApart,
  keepKeys,
  missionPairs,
  moveWithinKind,
  newExperience,
  reunite,
  sortByDate,
  storedOpen,
  withExperience,
} from '@/services/career'
import type { KeyedExperience } from '@/services/career'
import { monthPeriodText } from '@/services/period'
import { formatDate } from '@/utils/date'
import { scrollToElement } from '@/utils/scroll'

/** The two blocks, as on the CV. */
const BLOCKS: { kind: ExperienceKind; title: string; text: string; add: string }[] = [
  {
    kind: 'mission',
    title: 'Missions XPEHO',
    text: 'Elles arrivent toutes seules dès qu’elles commencent. Il vous reste à décrire ce que vous y avez fait.',
    add: 'Ajouter une mission absente',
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
/** Whether the window of a missing mission is open. */
const adding = ref(false)
const clients = shallowRef<ClientName[]>([])
const reading = useActionStatus()
/** Key of the mission to reunite with its twin, once confirmed. */
const reuniting = ref<string | null>(null)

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
  !experience.mission?.linked &&
  (!experience.title.trim() ||
    !clientName(experience).trim() ||
    !experience.start_date ||
    (!experience.end_date && endRequired(experience)))

/** Unfolds an experience and brings it on screen. */
async function openAt(key: string | undefined): Promise<void> {
  if (!key) return
  openKey.value = key
  await nextTick()
  scrollToElement(document.getElementById(`toggle-${key}`), 'center')
}

// The address may ask for one experience, by its place in the CV.
const asked = watch(entries, async (list) => {
  asked()
  await openAt(list[Number(route.query.experience ?? Number.NaN)]?.key)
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

const missions = computed(() =>
  (cv.draft.value?.experiences ?? []).filter(({ kind }) => kind === 'mission'),
)

/** Opens the window of a missing mission, with the clients it can choose from. */
async function openMissing(): Promise<void> {
  adding.value = true
  await reading.attempt(async () => {
    clients.value = await listClientNames()
  })
}

/** Puts a missing mission at its place by date, and opens it. */
async function addMission(mission: CvExperience): Promise<void> {
  adding.value = false
  const experiences = withExperience(cv.draft.value?.experiences ?? [], mission)
  const at = experiences.indexOf(mission)
  await restructure(experiences, 'Mission ajoutée à votre CV')
  await openAt(entries.value[at]?.key)
}

const pairs = computed(() => missionPairs(cv.draft.value?.experiences ?? []))
/** Pair an experience belongs to, if it seems to be twice on the CV. */
const pairOf = (experience: CvExperience | undefined) =>
  pairs.value.find(({ linked, own }) => linked === experience || own === experience)

/** Leaves one mission of the two and opens it. */
async function reuniteMissions(): Promise<void> {
  const pair = pairOf(entryOf(reuniting.value))
  reuniting.value = null
  if (!pair) return
  openKey.value = entries.value.find((entry) => entry.experience === pair.linked)?.key ?? null
  await restructure(reunite(cv.draft.value?.experiences ?? [], pair), 'Missions réunies')
}

/** Leaves the two missions on the CV, declared different. */
async function keepBoth(experience: CvExperience): Promise<void> {
  const pair = pairOf(experience)
  if (!pair) return
  await restructure(
    keepApart(cv.draft.value?.experiences ?? [], pair),
    'Les deux missions restent sur votre CV',
  )
}

/** Adds an empty experience at the head of its block and opens it; a mission is asked in a window. */
async function add(kind: ExperienceKind): Promise<void> {
  if (kind === 'mission') return openMissing()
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

/** Experience to remove, once confirmed. */
const removed = computed(() => entryOf(removing.value))
const removingMission = computed(() => removed.value?.kind === 'mission')
const removedName = computed(() =>
  removed.value ? experienceName(removed.value) : 'Cette expérience',
)
/** Mission of the commercial that the window offers to keep. */
const reunited = computed(() => pairOf(entryOf(reuniting.value))?.linked)
const upcoming = computed(() => cv.stored.value?.upcoming_missions ?? [])

/** Takes an experience out of the CV. */
async function remove(key: string): Promise<void> {
  const experience = entryOf(key)
  removing.value = null
  if (!experience) return
  const others = entries.value.filter((entry) => entry.key !== key).map((e) => e.experience)
  if (isBlank(experience)) return edit(others)
  const done = `${clientName(experience) || 'Expérience'} supprimée`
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
      <ul v-if="block.kind === 'mission' && upcoming.length" class="upcoming">
        <li v-for="mission in upcoming" :key="`${mission.project_name} ${mission.start_on}`">
          <b>À venir :</b> {{ mission.role }}, {{ mission.client_name }}, «
          {{ mission.project_name }} ». Elle rejoindra votre CV le
          {{ formatDate(mission.start_on) }}.
        </li>
      </ul>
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
            :twice="!!pairOf(item.experience)"
            @toggle="openKey = openKey === item.key ? null : item.key"
            @change="(values, field) => change(item.key, values, field)"
            @remove="ask(item.key)"
            @reunite="reuniting = item.key"
            @apart="keepBoth(item.experience)"
          />
        </template>
      </SortableList>
    </section>
  </CvPage>
  <ConfirmDialog
    :open="removing !== null"
    :title="removingMission ? 'Supprimer cette mission ?' : 'Supprimer cette expérience ?'"
    :confirm-label="removingMission ? 'Supprimer la mission' : 'Supprimer l’expérience'"
    :confirm-icon="Trash2"
    @confirm="remove(removing!)"
    @cancel="removing = null"
  >
    <p>
      <b>{{ removedName }}</b>
      et son texte quittent votre CV maître. Les versions déjà créées ne changent pas.
    </p>
  </ConfirmDialog>
  <MissingMissionDialog
    :open="adding"
    :clients="clients"
    :missions="missions"
    :error="reading.refusal.value"
    @save="addMission"
    @close="adding = false"
  />
  <ModalDialog
    :open="reuniting !== null"
    title="Réunir les deux missions ?"
    @close="reuniting = null"
  >
    <template v-if="reunited">
      <p>
        Il restera une seule mission chez <b>{{ clientName(reunited) }}</b> :
      </p>
      <ul>
        <li>
          poste, projet et dates saisis par votre commercial : {{ reunited.title }}, «
          {{ reunited.mission?.project_name }} »,
          {{ monthPeriodText(reunited.start_date, reunited.end_date) }}
        </li>
        <li>votre texte, vos compétences et le contexte de l’équipe</li>
      </ul>
    </template>
    <template #actions>
      <button type="button" class="btn" data-autofocus @click="reuniting = null">
        <Undo2 aria-hidden="true" :size="16" />Ne rien changer
      </button>
      <button type="button" class="btn btn--primary" @click="reuniteMissions">
        <Merge aria-hidden="true" :size="16" />Réunir
      </button>
    </template>
  </ModalDialog>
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
.upcoming {
  margin: 0 0 0.75rem;
  padding: 0;
  list-style: none;
}
</style>
