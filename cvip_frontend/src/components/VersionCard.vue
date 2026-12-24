<script setup lang="ts">
/** One version on the page of its consultant: its status, its menu, and its shares, folded under what they gave. */
import { computed, ref, useId } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  Archive,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  CircleCheckBig,
  CopyPlus,
  PenLine,
  Send,
  Trash2,
  Undo2,
} from '@lucide/vue'
import type { VersionSummary } from '@/api/cv/cv.api'
import type { Share } from '@/api/shares/shares.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import ShareCard from '@/components/ShareCard.vue'
import VersionStatusBadge from '@/components/VersionStatusBadge.vue'
import type { ShareActions } from '@/composables/useShareActions'
import { RouteName } from '@/router/route-name'
import { accessText, openedText } from '@/services/share-text'
import { formatDay } from '@/utils/date'

const props = defineProps<{
  version: VersionSummary
  /** Shares of the version, the latest first. */
  shares: Share[]
  canWrite: boolean
  actions: ShareActions
}>()
const emit = defineEmits<{
  mark: [status: 'draft' | 'ready']
  rename: []
  duplicate: []
  archive: []
  delete: []
}>()

const router = useRouter()
const now = new Date()
const open = ref(false)
const sharesId = useId()
const place = computed(() => ({ name: RouteName.Version, params: { id: props.version.id } }))
const unsent = computed(() => ['draft', 'ready'].includes(props.version.status))

/** Change of status a version not sent yet offers. */
const markAction = computed<MenuAction>(() =>
  props.version.status === 'ready'
    ? { label: 'Repasser en brouillon', icon: Undo2, run: () => emit('mark', 'draft') }
    : { label: 'Marquer comme prête', icon: CircleCheckBig, run: () => emit('mark', 'ready') },
)
const menu = computed<MenuAction[]>(() => [
  { label: 'Ouvrir', icon: ArrowUpRight, run: () => router.push(place.value) },
  ...(unsent.value ? [markAction.value] : []),
  { label: 'Dupliquer', icon: CopyPlus, run: () => emit('duplicate') },
  // The client of a sent or archived version is settled.
  {
    label: unsent.value ? 'Renommer ou changer de client' : 'Renommer',
    icon: PenLine,
    run: () => emit('rename'),
  },
  props.version.status === 'archived'
    ? {
        label: 'Supprimer définitivement',
        icon: Trash2,
        danger: true,
        run: () => emit('delete'),
      }
    : { label: 'Archiver', icon: Archive, danger: true, run: () => emit('archive') },
])
</script>

<template>
  <section class="card version" :aria-label="version.name">
    <div class="version__head">
      <div>
        <h3>
          <RouterLink :to="place">{{ version.name }}</RouterLink>
        </h3>
        <p class="hint">
          <template v-if="version.client">{{ version.client.name }}. </template>Modifiée le
          {{ formatDay(version.updated_at) }}
        </p>
      </div>
      <div class="actions">
        <span v-if="version.outdated" class="badge badge--warning">CV maître modifié depuis</span>
        <VersionStatusBadge :status="version.status" />
        <ActionMenu v-if="canWrite" :label="`Actions sur ${version.name}`" :actions="menu" />
      </div>
    </div>
    <template v-if="shares.length">
      <button
        type="button"
        class="version__shares"
        :aria-expanded="open"
        :aria-controls="open ? sharesId : undefined"
        @click="open = !open"
      >
        <Send aria-hidden="true" :size="16" />
        <span
          ><strong>{{ accessText(shares, now) }}</strong
          >{{ ' ' }}<span class="hint">{{ openedText(shares) }}</span></span
        >
        <component :is="open ? ChevronUp : ChevronDown" aria-hidden="true" :size="18" />
      </button>
      <div v-if="open" :id="sharesId" class="version__list">
        <ShareCard
          v-for="share in shares"
          :key="share.id"
          :share="share"
          :version="version.name"
          :client="version.client?.name ?? null"
          :actions="canWrite && version.status !== 'archived' ? actions : undefined"
        />
      </div>
    </template>
    <p v-else-if="unsent" class="hint">Pas encore partagée.</p>
  </section>
</template>

<style scoped lang="scss">
.version {
  display: grid;
  gap: 0.75rem;
  margin: 0;

  h3,
  p {
    margin: 0;
  }

  h3 {
    font-size: 1rem;
    overflow-wrap: anywhere;
  }

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.625rem;
  }

  &__shares {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    width: 100%;
    min-height: 2.75rem;
    padding: 0.375rem 0.75rem;
    border: 0;
    border-radius: 0.5625rem;
    background: #f1f5fa;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--color-primary-soft);
    }

    > span {
      flex: 1;
      min-width: 0;
    }

    // The numbers go to the next line together.
    .hint {
      display: inline-block;
    }

    svg {
      flex: none;
    }
  }

  &__list {
    display: grid;
    gap: 1.25rem;
  }
}
</style>
