<script setup lang="ts">
/** List of the consultants for the commercial team, filtered as one types, with a quick view of the one chosen. */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { listConsultants, listVersions, previewMasterCv } from '@/api/cv/cv.api'
import type { ConsultantSummary, VersionSummary } from '@/api/cv/cv.api'
import ConsultantPeek from '@/components/ConsultantPeek.vue'
import PersonAvatar from '@/components/PersonAvatar.vue'
import SkillBadges from '@/components/SkillBadges.vue'
import VersionCreateDialog from '@/components/VersionCreateDialog.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useStaleDelay } from '@/composables/useStaleDelay'
import { useVersionCreation } from '@/composables/useVersionCreation'
import { distinctValues } from '@/services/referential-admin'
import { freshestDate, isStale } from '@/services/cv-freshness'
import { fullName } from '@/services/person'
import { foldText } from '@/services/text'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const { status, attempt } = useActionStatus()
const creation = useVersionCreation()
const staleDays = useStaleDelay()
const now = new Date()

const consultants = ref<ConsultantSummary[]>([])
const loaded = ref(false)
const filters = reactive({ q: '', city: '', stale: false })
const search = computed(() => filters.q.trim())
/** Cities of the consultants listed, in order. */
const cities = computed(() => distinctValues(consultants.value.map(({ city }) => city ?? null)))

/** Whether the CV of a consultant needs an update. */
const isOld = (consultant: ConsultantSummary): boolean =>
  isStale(freshestDate(consultant.cv_updated_at, consultant.cv_confirmed_at), now, staleDays.value)

const shown = computed(() => {
  const wanted = foldText(search.value)
  return consultants.value.filter(
    (consultant) =>
      (!filters.stale || isOld(consultant)) &&
      (!filters.city || consultant.city === filters.city) &&
      [fullName(consultant), consultant.job_title ?? '', ...consultant.skills].some((text) =>
        foldText(text).includes(wanted),
      ),
  )
})

// Quick view.

/** Versions listed in the quick view. */
const LATEST = 2
const chosenId = ref<string | null>(null)
const chosen = computed(() => shown.value.find(({ id }) => id === chosenId.value) ?? null)
const versions = ref<VersionSummary[]>([])
const list = ref<HTMLElement | null>(null)

/** Row button of a consultant. */
const rowOf = (id: string): HTMLElement | null =>
  list.value?.querySelector<HTMLElement>(`[data-consultant="${id}"]`) ?? null

watch(
  () => chosen.value?.id,
  async (id) => {
    versions.value = []
    if (!id) return
    await attempt(async () => {
      const found = await listVersions(id)
      // Another consultant may have been chosen meanwhile.
      if (chosen.value?.id === id) versions.value = found.slice(0, LATEST)
    })
  },
)

/** Closes the quick view, the focus back on the row it came from. */
function closePeek(): void {
  if (chosenId.value) rowOf(chosenId.value)?.focus()
  chosenId.value = null
}

/** Shows the consultant this many rows further, from one end of the list to the other. */
async function step(by: number): Promise<void> {
  const at = shown.value.findIndex(({ id }) => id === chosenId.value)
  const next = shown.value[(at + by + shown.value.length) % shown.value.length]
  if (!next) return
  // The focus follows when it was on a row, not when it is on an arrow of the quick view.
  const onRow = list.value?.contains(document.activeElement)
  chosenId.value = next.id
  await nextTick()
  const row = rowOf(next.id)
  row?.scrollIntoView({ block: 'nearest' })
  if (onRow) row?.focus({ preventScroll: true })
}

/** Keys of the quick view: arrows to go from one consultant to the next, Escape to close. */
function onKeydown(event: KeyboardEvent): void {
  if (!chosen.value || event.ctrlKey || event.metaKey || event.altKey) return
  if ((event.target as Element).closest?.('input, select, textarea, dialog, [role=menu]')) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    void step(event.key === 'ArrowDown' ? 1 : -1)
  } else if (event.key === 'Escape') closePeek()
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

/** Rendering of the master CV of the consultant chosen, or `null` when it could not be loaded. */
async function loadMaster(): Promise<string | null> {
  const id = chosen.value?.id
  let html: string | null = null
  if (id)
    await attempt(async () => {
      html = await previewMasterCv(id)
    })
  return html
}

onMounted(async () => {
  loaded.value = await attempt(async () => {
    consultants.value = await listConsultants()
  })
})
const notice = computed(() => status.value ?? (creation.consultant ? null : creation.status))
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Consultants</h1>
        <p v-if="loaded" class="page-header__subtitle">
          <output>{{ shown.length }} sur {{ consultants.length }}</output>
        </p>
      </div>
    </header>
    <form class="filters" role="search" aria-label="Filtrer les consultants" @submit.prevent>
      <label for="consultant-q" class="visually-hidden">Nom, métier ou compétence</label>
      <input
        id="consultant-q"
        v-model="filters.q"
        type="search"
        placeholder="Nom, métier ou compétence"
      />
      <select v-if="cities.length" v-model="filters.city" aria-label="Ville">
        <option value="">Toutes les villes</option>
        <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
      </select>
      <label class="check">
        <input v-model="filters.stale" type="checkbox" />
        CV à mettre à jour seulement
      </label>
    </form>
    <output v-if="notice" :class="`message message--${notice.kind}`">{{ notice.text }}</output>

    <div v-if="loaded" :class="['people', { 'people--peek': chosen }]">
      <p v-if="shown.length === 0" class="card empty">
        Aucun consultant ne correspond. Élargissez la recherche.
      </p>
      <ul v-else ref="list" class="card people__list" aria-label="Consultants">
        <li
          v-for="consultant in shown"
          :key="consultant.id"
          :class="['row', { 'row--chosen': consultant.id === chosenId }]"
        >
          <PersonAvatar :name="fullName(consultant)" />
          <div class="row__name">
            <button
              type="button"
              :data-consultant="consultant.id"
              :aria-expanded="consultant.id === chosenId"
              @click="chosenId = consultant.id === chosenId ? null : consultant.id"
            >
              {{ fullName(consultant) }}
            </button>
            <span class="entry-detail">{{
              [consultant.job_title, consultant.city].filter(Boolean).join(' · ')
            }}</span>
          </div>
          <SkillBadges
            v-if="consultant.skills.length"
            class="row__skills"
            :skills="consultant.skills"
            :max="chosen ? 2 : 4"
            :search="search"
          />
          <span v-if="isOld(consultant)" class="badge badge--warning">CV à mettre à jour</span>
        </li>
      </ul>
      <ConsultantPeek
        v-if="chosen"
        :consultant="chosen"
        :versions="versions"
        :search="search"
        :can-write="session.can('writeVersions')"
        :load-master="loadMaster"
        @step="step"
        @close="closePeek"
        @create="creation.start({ id: chosen.id, name: fullName(chosen) })"
      />
    </div>
    <VersionCreateDialog :creation="creation" />
  </section>
</template>

<style scoped lang="scss">
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  margin-bottom: 1rem;

  input[type='search'] {
    flex: 1 1 16rem;
    min-width: 0;
  }
}

.people {
  display: grid;
  gap: 1.25rem;
  align-items: start;

  &--peek {
    @media (width > 56.25rem) {
      grid-template-columns: minmax(0, 1fr) 20.625rem;
    }

    // Room to scroll the last rows clear of the sheet.
    @media (width <= 56.25rem) {
      padding-bottom: 70dvh;
    }
  }

  &__list {
    margin: 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
  }
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.8125rem;
  min-height: 4rem;
  padding: 0.6875rem 1.125rem;
  border-bottom: 1px solid var(--color-border-soft);

  &:last-child {
    border: 0;
  }

  &:hover {
    background: var(--color-primary-faint);
  }

  &--chosen,
  &--chosen:hover {
    background: var(--color-primary-soft);
    box-shadow: inset 4px 0 var(--color-primary);
  }

  &__name {
    flex: 1 1 11.25rem;
    min-width: 0;

    button {
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-text);
      font: inherit;
      font-weight: 700;
      text-align: left;
      cursor: pointer;

      // The whole row opens the quick view.
      &::after {
        content: '';
        position: absolute;
        inset: 0;
      }

      &:focus-visible {
        outline: none;

        &::after {
          outline: 3px solid var(--color-primary);
          outline-offset: -3px;
        }
      }
    }
  }

  &__skills {
    justify-content: flex-end;
  }

  > .badge {
    flex: none;
  }

  @media (width <= 40rem) {
    padding-inline: 0.75rem;

    &__skills {
      display: none;
    }
  }
}
</style>
