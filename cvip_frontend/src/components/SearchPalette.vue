<script setup lang="ts">
/** « Rechercher »: the window opened by Ctrl K that goes to a page, a consultant, a version, a client or a project, or starts an action. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import type { Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Building2, FileText, FolderKanban, User, X, Zap } from '@lucide/vue'
import { listAllClients } from '@/api/clients/clients.api'
import { listConsultants, listVersionNames } from '@/api/cv/cv.api'
import { listAllProjects } from '@/api/projects/projects.api'
import { useCreateActions } from '@/composables/useCreateActions'
import type { NavigationEntry } from '@/router/navigation'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { searchGroups } from '@/services/search'
import type { SearchEntry, SearchGroup } from '@/services/search'
import { countOf } from '@/services/text'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{
  /** Pages of the menu of the user. */
  pages: NavigationEntry[]
}>()
const emit = defineEmits<{
  /** « Changer le mot de passe » was chosen: its window belongs to the application shell. */
  password: []
}>()

/** Line of the search, with what choosing it does. */
interface Entry extends SearchEntry {
  icon: Component
  run: () => unknown
}

const session = useSessionStore()
const router = useRouter()
const route = useRoute()
const creations = useCreateActions()
const id = useId()

const dialog = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const open = ref(false)
const query = ref('')
const active = ref(0)
/** Records found by the reading made at the opening, and whether part of it failed. */
const records = shallowRef<SearchGroup<Entry>[]>([])
const loading = ref(false)
const broken = ref(false)
/** Element that gets the focus back when the window closes. */
let opener: HTMLElement | null = null
/** Number of the latest reading: a slower answer to an earlier opening is dropped. */
let latest = 0

/** Goes to a page. */
const go =
  (name: RouteName, params: Record<string, string> = {}) =>
  () =>
    router.push({ name, params })

/** Reads what the rights of the user let them search; one part failing leaves the others. */
async function load(): Promise<void> {
  const ticket = ++latest
  const readings: Promise<SearchGroup<Entry>>[] = []
  if (session.can('readAllCvs')) {
    readings.push(
      listConsultants().then((list) => ({
        title: 'Consultants',
        entries: list
          .toSorted((a, b) => fullName(a).localeCompare(fullName(b), 'fr'))
          .map((person) => ({
            key: `consultant-${person.id}`,
            title: fullName(person),
            detail: [person.job_title, ...person.skills].filter(Boolean).join(', '),
            icon: User,
            run: go(RouteName.ConsultantVersions, { id: person.id }),
          })),
      })),
    )
  }
  if (session.can('writeVersions')) {
    readings.push(
      listVersionNames().then((list) => ({
        title: 'Versions',
        entries: list.map((version) => ({
          key: `version-${version.id}`,
          title: version.name,
          detail: [fullName(version.consultant), version.client?.name].filter(Boolean).join(', '),
          icon: FileText,
          run: go(RouteName.Version, { id: version.id }),
        })),
      })),
    )
  }
  if (session.can('manageClients') && session.can('manageProjects')) {
    readings.push(
      Promise.all([listAllClients(), listAllProjects()]).then(([clients, projects]) => ({
        title: 'Clients et projets',
        entries: [
          ...clients.map((client) => ({
            key: `client-${client.id}`,
            title: client.name,
            detail: client.sector_name ?? '',
            icon: Building2,
            run: go(RouteName.Client, { id: client.id }),
          })),
          ...projects.map((project) => ({
            key: `project-${project.id}`,
            title: project.name,
            detail: project.client_name,
            icon: FolderKanban,
            run: go(RouteName.Project, { id: project.id }),
          })),
        ],
      })),
    )
  }
  loading.value = true
  const answers = await Promise.allSettled(readings)
  if (ticket !== latest) return
  records.value = answers.flatMap((answer) => (answer.status === 'fulfilled' ? [answer.value] : []))
  broken.value = answers.some(({ status }) => status === 'rejected')
  loading.value = false
}

const groups = computed(() => {
  const actions: Entry[] = [
    ...creations.value.map((action) => ({
      key: `create-${action.key}`,
      title: action.label,
      icon: Zap,
      run: action.run,
    })),
    {
      key: 'password',
      title: 'Changer le mot de passe',
      icon: Zap,
      run: () => emit('password'),
    },
  ]
  const pages: Entry[] = props.pages.map(({ name, label, icon }) => ({
    key: `page-${name}`,
    title: label,
    icon,
    run: go(name),
  }))
  return searchGroups(
    [
      { title: 'Aller à', entries: pages },
      ...records.value,
      { title: 'Actions', entries: actions },
    ],
    query.value,
  )
})
const results = computed(() => groups.value.flatMap(({ entries }) => entries))
const chosen = computed(() => results.value[active.value])
/** Element id of a line, which the field names as the chosen one. */
const optionId = (key: string): string => `${id}-${key}`

/** What a screen reader hears once the results change. */
const summary = computed(() => {
  if (loading.value) return 'Recherche en cours'
  const count = results.value.length
  return count ? countOf(count, 'résultat', 'résultats') : 'Rien ne correspond.'
})

watch(query, () => (active.value = 0))

/** Opens the window; `from` gets the focus back (WebKit does not focus a clicked button). */
async function show(from?: HTMLElement | null): Promise<void> {
  if (open.value) return
  opener = from ?? (document.activeElement as HTMLElement | null)
  query.value = ''
  active.value = 0
  records.value = []
  broken.value = false
  open.value = true
  await nextTick()
  dialog.value?.showModal()
  input.value?.focus()
  await load()
}

/** Closes the window; `back` gives the focus to what opened it. */
function close(back = true): void {
  if (!open.value) return
  open.value = false
  latest += 1
  dialog.value?.close()
  if (back) (opener?.isConnected ? opener : document.getElementById('contenu'))?.focus()
}

/** Leaves the window and does what the line says. */
function run(entry: Entry): void {
  // The page reached takes the focus; an action opens its own window, which needs where to give it back.
  close(true)
  entry.run()
}

/** Keeps the chosen line in sight. */
async function reveal(): Promise<void> {
  await nextTick()
  if (chosen.value)
    document.getElementById(optionId(chosen.value.key))?.scrollIntoView?.({ block: 'nearest' })
}

/** Arrows choose, going round; Enter opens. */
function onKeydown(event: KeyboardEvent): void {
  // A button does its own thing on Enter.
  if (event.target instanceof HTMLButtonElement) return
  const count = results.value.length
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (!count) return
    active.value = (active.value + (event.key === 'ArrowDown' ? 1 : count - 1)) % count
    void reveal()
  } else if (event.key === 'Enter' && chosen.value) {
    event.preventDefault()
    run(chosen.value)
  }
}

/** Ctrl K, or Cmd K, opens and closes the search from anywhere. */
function onShortcut(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
  // Another window is open: the search must not cover what it asks.
  if (!open.value && document.querySelector('dialog[open]')) return
  event.preventDefault()
  if (open.value) close()
  else void show()
}

/** Closes on a click beside the window: its backdrop answers for the dialog itself. */
function onClick(event: MouseEvent): void {
  if (event.target === dialog.value) close()
}

onMounted(() => document.addEventListener('keydown', onShortcut))
onBeforeUnmount(() => document.removeEventListener('keydown', onShortcut))
// Leaving for another page by the browser closes it.
watch(
  () => route.fullPath,
  () => close(false),
)

defineExpose({ open: show })
</script>

<template>
  <!-- Escape closes a modal dialog natively; `cancel` keeps the state and the focus in step. -->
  <dialog
    v-if="open"
    ref="dialog"
    class="search"
    aria-label="Rechercher"
    @cancel.prevent="close()"
    @close="close()"
    @click="onClick"
    @keydown="onKeydown"
  >
    <div class="search__head">
      <input
        ref="input"
        v-model="query"
        type="text"
        role="combobox"
        aria-label="Rechercher"
        aria-autocomplete="list"
        aria-expanded="true"
        :aria-controls="`${id}-list`"
        :aria-activedescendant="chosen ? optionId(chosen.key) : undefined"
        placeholder="Un consultant, une version, un client, une action"
        autocomplete="off"
      />
      <button
        type="button"
        class="btn btn--icon search__close"
        aria-label="Fermer"
        @click="close()"
      >
        <X aria-hidden="true" :size="20" />
      </button>
    </div>
    <p v-if="broken" class="message message--error" role="alert">
      Une partie de la recherche n’a pas pu être lue.
    </p>
    <div
      :id="`${id}-list`"
      class="search__results"
      role="listbox"
      aria-label="Résultats"
      tabindex="0"
    >
      <div
        v-for="(group, index) in groups"
        :key="group.title"
        role="group"
        class="search__group"
        :aria-labelledby="`${id}-group-${index}`"
      >
        <!-- Hidden as a paragraph: it is read as the name of its group. -->
        <p :id="`${id}-group-${index}`" aria-hidden="true">{{ group.title }}</p>
        <div
          v-for="entry in group.entries"
          :id="optionId(entry.key)"
          :key="entry.key"
          role="option"
          class="search__option"
          :aria-selected="chosen?.key === entry.key"
          @click="run(entry)"
          @pointermove="active = results.indexOf(entry)"
        >
          <component :is="entry.icon" aria-hidden="true" :size="18" />
          <b>{{ entry.title }}</b>
          <small v-if="entry.detail">{{ entry.detail }}</small>
        </div>
      </div>
    </div>
    <p v-if="!results.length && !loading" class="empty">Rien ne correspond.</p>
    <p class="search__hint">Flèches pour choisir, Entrée pour ouvrir, Échap pour fermer.</p>
    <output class="visually-hidden">{{ summary }}</output>
  </dialog>
</template>

<style scoped lang="scss">
.search {
  width: min(37.5rem, calc(100vw - 1.5rem));
  max-height: 76vh;
  margin: 7vh auto auto;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-raised);

  &::backdrop {
    background: rgb(6 25 75 / 45%);
  }

  // The results scroll between the field and the hint.
  &[open] {
    display: flex;
    flex-direction: column;
  }

  &__head {
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--color-border);

    input {
      flex: 1;
      min-width: 0;
      min-height: 3.625rem;
      padding-inline: 1.25rem;
      border: 0;
      border-radius: 0;
      font-size: 1.125rem;

      &:focus {
        outline: none;
        box-shadow: inset 0 -2px var(--color-primary);
      }
    }
  }

  // A phone has no Escape key.
  &__close {
    display: none;
    margin-right: 0.5rem;

    @media (width <= 40rem) {
      display: inline-flex;
    }
  }

  &__results {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 0.5rem;
    overflow: auto;

    &:empty {
      display: none;
    }
  }

  &__group {
    > p {
      margin: 0;
      padding: 0.5625rem 0.75rem 0.1875rem;
      color: var(--color-muted);
      font-size: 0.8125rem;
      font-weight: 700;
    }
  }

  .message {
    margin: 0.5rem 0.75rem 0;
  }

  &__option {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 2.75rem;
    padding: 0.25rem 0.75rem;
    border-radius: 0.5rem;
    cursor: pointer;

    &[aria-selected='true'] {
      background: var(--color-primary-soft);
    }

    svg {
      flex: none;
      color: var(--color-muted);
    }

    b {
      flex: none;
      max-width: 70%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    small {
      min-width: 0;
      overflow: hidden;
      color: var(--color-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__hint {
    margin: 0;
    padding: 0.5rem 1.25rem;
    border-top: 1px solid var(--color-border);
    color: var(--color-muted);
    font-size: 0.8125rem;
  }
}
</style>
