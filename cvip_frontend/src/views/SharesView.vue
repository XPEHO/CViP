<script setup lang="ts">
/** Shares of every version, for the commercial team: the access requests to answer, then who received what, and until when. */
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronDown } from '@lucide/vue'
import { searchShares } from '@/api/shares/shares.api'
import type { ShareFilters } from '@/api/shares/shares.api'
import AccessAnswerDialogs from '@/components/AccessAnswerDialogs.vue'
import AccessRequestCard from '@/components/AccessRequestCard.vue'
import IssuedLinksNotice from '@/components/IssuedLinksNotice.vue'
import ShareCard from '@/components/ShareCard.vue'
import ShareDialogs from '@/components/ShareDialogs.vue'
import { useAccessAnswers } from '@/composables/useAccessAnswers'
import { useActionStatus } from '@/composables/useActionStatus'
import { usePagedList } from '@/composables/usePagedList'
import { useShareActions } from '@/composables/useShareActions'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { useAccessRequestsStore } from '@/stores/access-requests'

const requests = useAccessRequestsStore()
const actions = useActionStatus()
const { status, pending, attempt } = actions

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

/** Reads the requests again, with the shares when an answer changed them. */
const refresh = (withShares: boolean): Promise<boolean> =>
  attempt(async () => {
    await Promise.all([requests.load(), withShares ? reload() : undefined])
  })

const answers = useAccessAnswers({ actions, give: shareActions.give, reload: refresh })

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
    <output v-if="status && !answers.answering" :class="`message message--${status.kind}`">{{
      status.text
    }}</output>
    <IssuedLinksNotice class="links" :actions="shareActions" />

    <section v-if="requests.items.length" class="card" aria-labelledby="requests-title">
      <h2 id="requests-title">À traiter</h2>
      <ul class="requests">
        <li v-for="request in requests.items" :key="request.id">
          <AccessRequestCard
            :request="request"
            @accept="answers.open({ answer: 'accept', request })"
            @refuse="answers.open({ answer: 'refuse', request })"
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
    <AccessAnswerDialogs :answers="answers" />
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
