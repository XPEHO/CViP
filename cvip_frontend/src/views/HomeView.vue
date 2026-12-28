<script setup lang="ts">
/** Home page: what waits for a decision of the signed-in user, and short lists beside it. */
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  ChevronDown,
  CircleCheckBig,
  Eye,
  FilePlus,
  KeyRound,
  Merge,
  RotateCw,
  UserCheck,
} from '@lucide/vue'
import { confirmMasterCv, previewMasterCv, saveMasterCv } from '@/api/cv/cv.api'
import AccessAnswerDialogs from '@/components/AccessAnswerDialogs.vue'
import DeclaredMissionDialog from '@/components/DeclaredMissionDialog.vue'
import HomeAside from '@/components/HomeAside.vue'
import HomeTaskItem from '@/components/HomeTaskItem.vue'
import type { TaskAnswer } from '@/components/HomeTaskItem.vue'
import IssuedLinksNotice from '@/components/IssuedLinksNotice.vue'
import ReuniteDialog from '@/components/ReuniteDialog.vue'
import ShareDialogs from '@/components/ShareDialogs.vue'
import { useAccessAnswers } from '@/composables/useAccessAnswers'
import { useActionStatus } from '@/composables/useActionStatus'
import { useCreateActions } from '@/composables/useCreateActions'
import { useDeclaredAnswers } from '@/composables/useDeclaredAnswers'
import { useShareActions } from '@/composables/useShareActions'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { keepApart, missionPairs, reunite } from '@/services/career'
import { greetingOf, taskSources } from '@/services/home'
import type { HomeTask } from '@/services/home'
import { countOf } from '@/services/text'
import { useHomeStore } from '@/stores/home'
import { useSessionStore } from '@/stores/session'

const router = useRouter()
const toast = useToast()
const session = useSessionStore()
const home = useHomeStore()
const actions = useActionStatus()
const { status, pending, attempt } = actions

/** Tasks listed at first, and added each time more are asked for. */
const TASK_STEP = 20

const user = computed(() => session.user!)
const creations = useCreateActions()

const greeting = computed(() =>
  greetingOf(home.data.cv?.content.first_name ?? user.value.name, new Date()),
)
/** Whether a part of the tasks could not be read. */
const broken = computed(() => taskSources(user.value).some((source) => home.failed.has(source)))
/** Whether nothing more is coming: every part of the tasks has answered. */
const sure = computed(() => home.complete && !broken.value)

const subtitle = computed(() => {
  const { date } = greeting.value
  const count = home.tasks.length
  if (count) return `${date}. ${countOf(count, 'chose', 'choses')} à traiter.`
  return sure.value ? `${date}. Tout est à jour.` : `${date}.`
})

const limit = ref(TASK_STEP)
const shown = computed(() => home.tasks.slice(0, limit.value))
/** Element holding the listed tasks. */
const list = ref<HTMLElement | null>(null)

/** Lists the next tasks and moves the focus to the first of them. */
async function showMore(): Promise<void> {
  const before = limit.value
  limit.value += TASK_STEP
  await nextTick()
  list.value?.children[before]?.querySelector<HTMLElement>('.actions :is(button, a)')?.focus()
}

/** Main button of the page: a new account for who manages them, else a new version. */
const first = computed(() => {
  const key = session.can('manageAccounts') ? 'account' : 'version'
  const action = creations.value.find((entry) => entry.key === key)
  if (!action) return null
  return key === 'account'
    ? action
    : { label: 'Créer une version', icon: FilePlus, run: action.run }
})

/** Reads everything again. */
const reload = (): Promise<void> => home.load({ full: true })

const shareActions = useShareActions(() => home.fetch('shares'))
const accessAnswers = useAccessAnswers({
  actions,
  give: shareActions.give,
  reload: (withShares) =>
    Promise.all([home.fetch('requests'), withShares ? home.fetch('shares') : undefined]),
})
const declaredAnswers = useDeclaredAnswers({
  actions,
  created: async () => {
    toast.show('Mission créée et reliée au CV du consultant')
    await Promise.all([home.fetch('declared'), home.fetch('overview')])
  },
})

/** Task of the two missions to reunite, once confirmed. */
const reuniting = ref<(HomeTask & { kind: 'twin' }) | null>(null)
/** The two missions a task is about, if they are still on the CV. */
const pairOf = (task: HomeTask & { kind: 'twin' }) => {
  const experiences = home.data.cv?.content.experiences ?? []
  const own = experiences[task.index]
  return missionPairs(experiences).find((pair) => pair.own === own)
}
/** Mission of the commercial that the window offers to keep. */
const reunited = computed(() => (reuniting.value ? pairOf(reuniting.value)?.linked : undefined))

/** Saves what becomes of a mission present twice on the own CV. */
async function settleTwin(task: HomeTask & { kind: 'twin' }, together: boolean): Promise<void> {
  reuniting.value = null
  const cv = home.data.cv
  const id = user.value.consultant_id
  if (!cv || !id) return
  const { experiences } = cv.content
  const pair = pairOf(task)
  if (!pair) return
  const next = together ? reunite(experiences, pair) : keepApart(experiences, pair)
  const saved = await attempt(async () => {
    await saveMasterCv(id, { ...cv.content, experiences: next }, cv.updated_at)
  })
  // Read again either way: a refusal means the CV changed elsewhere.
  await home.fetch('cv')
  if (saved) {
    toast.show(together ? 'Missions réunies' : 'Les deux missions restent sur votre CV')
  }
}

/** Declares the own CV up to date. */
async function confirmCv(): Promise<void> {
  const cv = home.data.cv
  const id = user.value.consultant_id
  if (!cv || !id) return
  const done = await attempt(async () => {
    await confirmMasterCv(id, cv.updated_at)
  })
  await home.fetch('cv')
  if (done) toast.show('Merci. La date de votre CV est celle d’aujourd’hui.')
}

/** Puts a task aside until tomorrow, with a way back. */
function later({ id }: HomeTask): void {
  home.setAside(id, true)
  toast.show('Mis de côté jusqu’à demain', () => home.setAside(id, false))
}

/** Goes to a page, asking it for something. */
const go =
  (name: RouteName, query: Record<string, string> = {}, params = {}) =>
  () =>
    router.push({ name, query, params })

/** Answers of a task, the expected one first. */
function answersOf(task: HomeTask): TaskAnswer[] {
  switch (task.kind) {
    case 'request':
      return [
        {
          label: 'Donner l’accès',
          icon: UserCheck,
          run: () => accessAnswers.open({ answer: 'accept', request: task.request }),
        },
        {
          label: 'Refuser',
          run: () => accessAnswers.open({ answer: 'refuse', request: task.request }),
        },
      ]
    case 'declared':
      return [
        {
          label: 'Créer la mission',
          icon: FilePlus,
          run: () => declaredAnswers.open(task.mission),
        },
        { label: 'Ignorer', run: () => declaredAnswers.ignore(task.mission) },
      ]
    case 'closing': {
      const { share } = task
      const target = { share, version: share.version.name, client: share.client?.name ?? null }
      return [
        {
          label: 'Prolonger',
          icon: CalendarPlus,
          run: () => shareActions.open({ name: 'extend', target }),
        },
        {
          label: 'Voir le partage',
          icon: Eye,
          run: go(RouteName.Version, {}, { id: share.version.id }),
        },
      ]
    }
    case 'locked':
      return [
        {
          label: 'Voir le partage',
          icon: Eye,
          run: go(RouteName.Version, {}, { id: task.versionId }),
        },
      ]
    case 'outdated':
      return [
        {
          label: 'Voir les écarts',
          icon: Eye,
          run: go(RouteName.Version, { faire: 'ecarts' }, { id: task.versionId }),
        },
      ]
    case 'ending':
      return task.asManager
        ? [
            {
              label: 'Ouvrir la fiche',
              icon: ArrowUpRight,
              run: go(RouteName.ConsultantVersions, {}, { id: task.consultantId }),
            },
          ]
        : [{ label: 'Voir les missions', icon: Eye, run: go(RouteName.Missions) }]
    case 'idle':
      return [{ label: 'Voir les missions', icon: Eye, run: go(RouteName.Missions) }]
    case 'describe':
      return [
        { label: 'Compléter', run: go(RouteName.MyCareer, { experience: String(task.index) }) },
      ]
    case 'twin':
      return [
        { label: 'Réunir', run: () => (reuniting.value = task) },
        { label: 'Garder les deux', run: () => settleTwin(task, false) },
      ]
    case 'bare':
      return [{ label: 'Ajouter', run: go(RouteName.MySkills) }]
    case 'confirm':
      return [
        { label: 'Relire mon CV', run: go(RouteName.MyCv) },
        { label: 'Mon CV est à jour', icon: Check, run: confirmCv },
      ]
    case 'review':
      return [
        {
          label: 'Vérifier',
          icon: Check,
          run: go(RouteName.SkillsReferential, { faire: 'verifier', cible: task.skillId }),
        },
        {
          label: 'Fusionner',
          icon: Merge,
          run: go(RouteName.SkillsReferential, { faire: 'fusionner', cible: task.skillId }),
        },
      ]
    case 'uncategorised':
      return [{ label: 'Classer', run: go(RouteName.SkillsReferential, { faire: 'classer' }) }]
    case 'dormant':
      return [
        {
          label: 'Réinitialiser le mot de passe',
          icon: KeyRound,
          run: go(RouteName.Accounts, { faire: 'reinitialiser', cible: task.accountId }),
        },
      ]
    case 'stale':
      return []
  }
}

/** CV a task lets look at without leaving the page. */
function previewOf(task: HomeTask) {
  if (task.kind !== 'stale') return undefined
  const { consultantId, name } = task
  return {
    label: 'Voir le CV',
    icon: Eye,
    title: `CV maître de ${name}`,
    load: async () => {
      let html: string | null = null
      await attempt(async () => {
        html = await previewMasterCv(consultantId)
      })
      return html
    },
  }
}

/** Whether a window holds the message of the last action. */
const inWindow = computed(() => !!accessAnswers.answering || !!declaredAnswers.creating)

onMounted(reload)
</script>

<template>
  <!-- Signing out empties the session before the page leaves. -->
  <section v-if="session.user" class="page">
    <header class="page-header">
      <div>
        <h1>{{ greeting.title }}</h1>
        <p class="page-header__subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="first" class="actions">
        <button type="button" class="btn btn--primary" @click="first.run()">
          <component :is="first.icon" aria-hidden="true" :size="16" />{{ first.label }}
        </button>
      </div>
    </header>
    <output v-if="status && !inWindow" :class="`message message--${status.kind}`">{{
      status.text
    }}</output>
    <IssuedLinksNotice class="links" :actions="shareActions" />

    <div class="home">
      <section class="home__tasks" aria-labelledby="tasks-title">
        <h2 id="tasks-title">À traiter</h2>
        <div v-if="broken" class="message message--error" role="alert">
          Une partie de ce qui attend n’a pas pu être lue.
          <button type="button" class="btn btn--small" @click="reload">
            <RotateCw aria-hidden="true" :size="16" />Réessayer
          </button>
        </div>
        <ul v-if="home.tasks.length" ref="list" class="card home__list">
          <li v-for="task in shown" :key="task.id">
            <HomeTaskItem
              :task="task"
              :answers="answersOf(task)"
              :preview="previewOf(task)"
              @later="later(task)"
            />
          </li>
        </ul>
        <div v-else-if="sure" class="card empty">
          <CircleCheckBig aria-hidden="true" :size="34" />
          <p><strong>Tout est traité.</strong></p>
          <p>Ce qui attend une décision de votre part arrivera ici.</p>
        </div>
        <p v-else-if="!broken" class="card empty">Chargement…</p>
        <button
          v-if="home.tasks.length > limit"
          type="button"
          class="btn home__more"
          @click="showMore"
        >
          <ChevronDown aria-hidden="true" :size="16" />Afficher plus de tâches
        </button>
      </section>
      <div class="home__aside">
        <HomeAside :user="user" :data="home.data" :failed="home.failed" />
      </div>
    </div>

    <AccessAnswerDialogs :answers="accessAnswers" />
    <DeclaredMissionDialog
      v-if="session.can('manageProjects')"
      :mission="declaredAnswers.creating"
      :clients="declaredAnswers.clients"
      :projects="declaredAnswers.projects"
      :pending="pending"
      :error="actions.refusal.value"
      @save="declaredAnswers.create"
      @close="declaredAnswers.close"
    />
    <ShareDialogs :actions="shareActions" />
    <ReuniteDialog
      :open="reuniting !== null"
      :mission="reunited"
      @confirm="reuniting && settleTwin(reuniting, true)"
      @close="reuniting = null"
    />
  </section>
</template>

<style scoped lang="scss">
.links {
  margin-bottom: 1rem;
}

.home {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20.625rem;
  gap: 1.25rem;
  align-items: start;

  @media (width <= 67.5rem) {
    grid-template-columns: minmax(0, 1fr);
  }

  &__tasks,
  &__aside {
    display: grid;
    gap: 0.75rem;
    align-content: start;
  }

  &__aside {
    gap: 1.125rem;
  }

  &__more {
    justify-self: center;
  }

  h2 {
    margin: 0;
    font-size: 1.125rem;
  }

  &__list {
    margin: 0;
    padding: 0;
    overflow: clip;
    list-style: none;

    li {
      padding: 1rem 1.125rem;
    }

    li + li {
      border-top: 1px solid var(--color-border-soft);
    }

    p {
      margin: 0;
    }
  }

  .empty {
    margin: 0;

    p {
      margin: 0.25rem 0 0;
    }

    svg {
      color: var(--color-success);
    }
  }
}

.message .btn {
  margin-left: 0.5rem;
}
</style>
