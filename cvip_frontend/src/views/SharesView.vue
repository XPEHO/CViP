<script setup lang="ts">
/** Shares of every version, for the commercial team: the access requests to answer, then who received what, and until when. */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Undo2, ChevronDown } from '@lucide/vue'
import { acceptAccessRequest, refuseAccessRequest, searchShares } from '@/api/shares/shares.api'
import type { AccessRequest, ShareFilters } from '@/api/shares/shares.api'
import AccessAcceptDialog from '@/components/AccessAcceptDialog.vue'
import AccessRequestCard from '@/components/AccessRequestCard.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import IssuedLinksNotice from '@/components/IssuedLinksNotice.vue'
import ShareCard from '@/components/ShareCard.vue'
import ShareDialogs from '@/components/ShareDialogs.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { usePagedList } from '@/composables/usePagedList'
import { useShareActions } from '@/composables/useShareActions'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { useAccessRequestsStore } from '@/stores/access-requests'

const toast = useToast()
const requests = useAccessRequestsStore()
const { status, pending, attempt } = useActionStatus()

const filters = reactive({ q: '', include_ended: false })

/** Filters the user has set; the others are left out of the request. */
function activeFilters(): ShareFilters {
  const active: ShareFilters = {}
  if (filters.q.trim()) active.q = filters.q.trim()
  if (filters.include_ended) active.include_ended = true
  return active
}
const {
  items: shares,
  hasMore,
  table: list,
  reload,
  search,
  loadMore,
} = usePagedList(searchShares, activeFilters, attempt, 'h2 a')
/** Whether the first answer came: only then can the list be called empty. */
const loaded = ref(false)

/** Pause in the typing after which the search is sent, in milliseconds. */
const TYPING_PAUSE = 300
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => filters.q,
  () => {
    clearTimeout(timer)
    timer = setTimeout(search, TYPING_PAUSE)
  },
)
onBeforeUnmount(() => clearTimeout(timer))
/** Searches at once, in place of the search the typing was about to send. */
function searchNow(): Promise<void> {
  clearTimeout(timer)
  return search()
}

// The requests too: a share says until when an access can be given.
const shareActions = useShareActions(() => refresh(true))

// Access requests.

/** Request being answered, and how. */
const answering = ref<{ answer: 'accept' | 'refuse'; request: AccessRequest } | null>(null)
const accepted = computed(() =>
  answering.value?.answer === 'accept' ? answering.value.request : null,
)
const refused = computed(() =>
  answering.value?.answer === 'refuse' ? answering.value.request : null,
)
const dialogError = computed(() => (status.value?.kind === 'error' ? status.value.text : null))

/** Opens the window of an answer, or closes it. */
function answer(next: typeof answering.value): void {
  status.value = null
  answering.value = next
}

/** Reads the requests again, with the shares when an answer changed them. */
const refresh = (withShares: boolean): Promise<boolean> =>
  attempt(async () => {
    await Promise.all([requests.load(), withShares ? reload() : undefined])
  })

/** Closes the window of an answer; after a refusal by the server, a colleague may have answered first: the lists are read again. */
async function closeAnswer(): Promise<void> {
  const refusedByServer = status.value?.kind === 'error'
  answer(null)
  if (refusedByServer) await refresh(true)
}

/** Gives the access asked for and shows its link. */
async function accept(days: number | null): Promise<void> {
  const request = accepted.value
  if (!request) return
  const done = await attempt(async () => {
    const { recipients } = await acceptAccessRequest(request.id, days)
    answer(null)
    shareActions.give(recipients)
  })
  if (done) await refresh(true)
}

/** Refuses the request. */
async function refuse(): Promise<void> {
  const request = refused.value
  if (!request) return
  const done = await attempt(() => refuseAccessRequest(request.id))
  if (!done) return
  answer(null)
  toast.show('Demande refusée')
  await refresh(false)
}

onMounted(async () => {
  loaded.value = await refresh(true)
})
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Partages</h1>
        <p class="page-header__subtitle">Qui a reçu quoi, et jusqu’à quand.</p>
      </div>
    </header>
    <output v-if="status && !answering" :class="`message message--${status.kind}`">{{
      status.text
    }}</output>
    <IssuedLinksNotice class="links" :actions="shareActions" />

    <section v-if="requests.items.length" class="card" aria-labelledby="requests-title">
      <h2 id="requests-title">À traiter</h2>
      <ul class="requests">
        <li v-for="request in requests.items" :key="request.id">
          <AccessRequestCard
            :request="request"
            @accept="answer({ answer: 'accept', request })"
            @refuse="answer({ answer: 'refuse', request })"
          />
        </li>
      </ul>
    </section>

    <form
      class="filters"
      role="search"
      aria-label="Filtrer les partages"
      @submit.prevent="searchNow"
    >
      <label for="share-q" class="visually-hidden">Consultant, client ou destinataire</label>
      <input
        id="share-q"
        v-model="filters.q"
        type="search"
        placeholder="Consultant, client ou destinataire"
      />
      <label class="check">
        <input v-model="filters.include_ended" type="checkbox" @change="searchNow" />
        Afficher aussi les partages terminés
      </label>
    </form>

    <div ref="list" class="shares">
      <ShareCard
        v-for="share in shares"
        :key="share.id"
        :share="share"
        :version="share.version.name"
        :client="share.client?.name ?? null"
        :actions="shareActions"
      >
        <template #title>
          {{ fullName(share.consultant) }},
          <RouterLink :to="{ name: RouteName.Version, params: { id: share.version.id } }">{{
            share.version.name
          }}</RouterLink>
        </template>
      </ShareCard>
      <p v-if="loaded && shares.length === 0" class="card empty">Aucun partage.</p>
      <button v-if="hasMore" class="btn more" type="button" :disabled="pending" @click="loadMore">
        <ChevronDown aria-hidden="true" :size="16" />Afficher plus de partages
      </button>
    </div>

    <ShareDialogs :actions="shareActions" />
    <AccessAcceptDialog
      :request="accepted"
      :pending="pending"
      :error="dialogError"
      @submit="accept"
      @close="closeAnswer"
    />
    <ConfirmDialog
      :open="refused !== null"
      title="Refuser cette demande ?"
      confirm-label="Refuser"
      cancel-label="Annuler"
      :cancel-icon="Undo2"
      :pending="pending"
      :error="dialogError"
      @confirm="refuse"
      @cancel="closeAnswer"
    >
      <p>
        <strong>{{ refused?.name }}</strong> n’aura pas accès au CV. CViP n’envoie pas d’e-mail :
        prévenez cette personne si besoin.
      </p>
    </ConfirmDialog>
  </section>
</template>

<style scoped lang="scss">
.links {
  margin-bottom: 1rem;
}

.requests {
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    padding: 0.875rem 0;
    border-bottom: 1px solid var(--color-border-soft);

    &:last-child {
      padding-bottom: 0;
      border: 0;
    }
  }
}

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

.shares {
  display: grid;
  gap: 1rem;
}

.more {
  justify-self: center;
}
</style>
