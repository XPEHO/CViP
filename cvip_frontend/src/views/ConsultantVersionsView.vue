<script setup lang="ts">
/** Page of a consultant for the commercial team: their versions with who received them, their master CV and their profile in brief. */
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ChevronDown, ChevronUp, CopyPlus, Eye, FilePlus, PenLine } from '@lucide/vue'
import { listAllClients } from '@/api/clients/clients.api'
import {
  deleteVersion,
  duplicateVersion,
  getMasterCv,
  listConsultants,
  listVersions,
  previewMasterCv,
  updateVersion,
} from '@/api/cv/cv.api'
import type { CvVersion, MasterCv, VersionSummary } from '@/api/cv/cv.api'
import { listAllShares } from '@/api/shares/shares.api'
import type { ListedShare } from '@/api/shares/shares.api'
import CvPreviewButton from '@/components/CvPreviewButton.vue'
import IssuedLinksNotice from '@/components/IssuedLinksNotice.vue'
import ShareDialogs from '@/components/ShareDialogs.vue'
import SkillBadges from '@/components/SkillBadges.vue'
import VersionArchiveDialog from '@/components/VersionArchiveDialog.vue'
import VersionCard from '@/components/VersionCard.vue'
import VersionCreateDialog from '@/components/VersionCreateDialog.vue'
import VersionDeleteDialog from '@/components/VersionDeleteDialog.vue'
import VersionNameDialog from '@/components/VersionNameDialog.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useShareActions } from '@/composables/useShareActions'
import { useStaleDelay } from '@/composables/useStaleDelay'
import { useToast } from '@/composables/useToast'
import { useVersionCreation } from '@/composables/useVersionCreation'
import { RouteName } from '@/router/route-name'
import { freshestDate, freshnessText, isStale } from '@/services/cv-freshness'
import { fullName } from '@/services/person'
import { countOf } from '@/services/text'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ id: string }>()
const router = useRouter()
const session = useSessionStore()
const toast = useToast()
const staleDays = useStaleDelay()
const { status, pending, attempt } = useActionStatus()
const now = new Date()

const master = ref<MasterCv | null>(null)
const versions = ref<VersionSummary[]>([])
const shares = ref<ListedShare[]>([])

const content = computed(() => master.value?.content ?? null)
const name = computed(() => (content.value ? fullName(content.value) : ''))
const consultantInactive = computed(() => master.value?.consultant_active === false)
const canWrite = computed(() => session.can('writeVersions') && !consultantInactive.value)
const freshAt = computed(() =>
  master.value ? freshestDate(master.value.updated_at, master.value.confirmed_at ?? null) : null,
)
const skills = computed(() => (content.value?.skills ?? []).map((skill) => skill.name))

/** Reads the shares of every version. */
async function readShares(): Promise<void> {
  shares.value = await listAllShares({ consultant_id: props.id, include_ended: true })
}
/** Reads the versions and their shares. */
async function readVersions(): Promise<void> {
  const [list] = await Promise.all([listVersions(props.id), readShares()])
  versions.value = list
}
/** Reads the versions again, an action having changed them. */
const reload = (): Promise<boolean> => attempt(readVersions)
/** Loads the master CV, the versions and their shares, together. */
const load = (): Promise<boolean> =>
  attempt(async () => {
    const [cv] = await Promise.all([getMasterCv(props.id), readVersions()])
    master.value = cv
  })

const shareActions = useShareActions(() => attempt(readShares))
const creation = useVersionCreation()
/** Shares of a version. */
const sharesOf = ({ id }: VersionSummary): ListedShare[] =>
  shares.value.filter(({ version }) => version.id === id)

// Going from one consultant to the next.

/** Consultants of the list, in its order; empty when it could not be read. */
const others = ref<string[]>([])
/** Consultant this many places further in the list, from one end to the other; `null` when there is none. */
function neighbour(step: number): string | null {
  const at = others.value.indexOf(props.id)
  if (at < 0 || others.value.length < 2) return null
  return others.value[(at + step + others.value.length) % others.value.length] ?? null
}
const arrows = useTemplateRef<HTMLButtonElement[]>('arrows')
const ARROWS = [
  { step: -1, label: 'Consultant précédent', icon: ChevronUp },
  { step: 1, label: 'Consultant suivant', icon: ChevronDown },
]
/** Opens the page of a neighbour, which gives the focus back to the same arrow. */
async function go(step: number): Promise<void> {
  const id = neighbour(step)
  if (!id) return
  await router.push({
    name: RouteName.ConsultantVersions,
    params: { id },
    state: { arrow: step },
  })
}
/** Reads the list of the consultants, only of use to go from one to the next. */
async function loadOthers(): Promise<void> {
  try {
    others.value = (await listConsultants()).map(({ id }) => id)
  } catch {
    // Without it the page only loses its arrows.
    return
  }
}
onMounted(async () => {
  const step: unknown = globalThis.history.state?.arrow
  await Promise.all([load(), loadOthers()])
  if (step) arrows.value?.[ARROWS.findIndex((arrow) => arrow.step === step)]?.focus()
})

// Actions on a version, one window at a time.

/** Window open, and the version it is about. */
const dialog = ref<{
  name: 'duplicate' | 'rename' | 'archive' | 'delete'
  version: VersionSummary
} | null>(null)
/** Whether the version of the window still changes, its client included. */
const editable = computed(() => ['draft', 'ready'].includes(dialog.value?.version.status ?? ''))
const clients = ref<{ id: string; name: string }[]>([])
const dialogError = computed(() => (status.value?.kind === 'error' ? status.value.text : null))

/** Opens a window, without the error of the previous one. */
function show(next: NonNullable<typeof dialog.value>): void {
  status.value = null
  dialog.value = next
}
/** Closes the window. */
function close(): void {
  status.value = null
  dialog.value = null
}
/** Opens the window that names a version or its copy, its clients loaded. */
async function showNaming(name: 'duplicate' | 'rename', version: VersionSummary): Promise<void> {
  const loaded = await attempt(async () => {
    clients.value = await listAllClients()
  })
  if (loaded) show({ name, version })
}

/** Renames the version of the window, and changes its client while it is not sent. */
async function rename(values: { name: string; client_id?: string | null }): Promise<void> {
  await confirm((id) => updateVersion(id, values), 'Version renommée')
}

/** Marks a version as ready to be shared, or as a draft again. */
async function mark(id: string, next: 'draft' | 'ready', undoable = true) {
  const done = await attempt(async () => {
    await updateVersion(id, { status: next })
  })
  if (!done) return
  toast.show(
    next === 'ready' ? 'Version prête à partager' : 'Version repassée en brouillon',
    undoable ? () => mark(id, next === 'ready' ? 'draft' : 'ready', false) : undefined,
  )
  await reload()
}

/** Duplicates the version of the window and opens the copy. */
async function duplicate(values: { name?: string; client_id?: string | null }): Promise<void> {
  const source = dialog.value?.version
  if (!source) return
  let copy = null as CvVersion | null
  await attempt(async () => {
    copy = await duplicateVersion(source.id, values)
  })
  if (!copy) return
  close()
  await router.push({ name: RouteName.Version, params: { id: copy.id } })
  toast.show('Copie créée')
}

/** Runs the action confirmed in the window, then reads the versions again. */
async function confirm(action: (id: string) => Promise<unknown>, done: string): Promise<void> {
  const version = dialog.value?.version
  if (!version) return
  const ok = await attempt(async () => {
    await action(version.id)
  })
  if (!ok) return
  close()
  toast.show(done)
  await reload()
}

/** Rendering of the master CV, or `null` when it could not be loaded (the status says why). */
async function loadMaster(): Promise<string | null> {
  let html: string | null = null
  await attempt(async () => {
    html = await previewMasterCv(props.id)
  })
  return html
}
/** Message of the page: the errors of an open window stay in it. */
const notice = computed(() => {
  if (status.value && !dialog.value) return status.value
  return creation.consultant ? null : creation.status
})
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">
          <RouterLink :to="{ name: RouteName.Consultants }">Consultants</RouterLink>
        </p>
        <h1>{{ name || 'Consultant' }}</h1>
        <p v-if="content?.job_title || master?.city" class="page-header__subtitle">
          {{ [content?.job_title, master?.city].filter(Boolean).join(' · ') }}
        </p>
      </div>
      <div v-if="content" class="actions">
        <template v-if="neighbour(1)">
          <button
            v-for="arrow in ARROWS"
            :key="arrow.step"
            ref="arrows"
            type="button"
            class="btn btn--icon"
            :aria-label="arrow.label"
            :title="arrow.label"
            @click="go(arrow.step)"
          >
            <component :is="arrow.icon" aria-hidden="true" :size="18" />
          </button>
        </template>
        <CvPreviewButton
          label="Voir le CV maître"
          :icon="Eye"
          title="CV maître"
          :load="loadMaster"
        />
        <button
          v-if="canWrite"
          type="button"
          class="btn btn--primary"
          @click="creation.start({ id, name })"
        >
          <FilePlus aria-hidden="true" :size="16" />Créer une version
        </button>
      </div>
    </header>
    <output v-if="notice" :class="`message message--${notice.kind}`">{{ notice.text }}</output>

    <p v-if="content && consultantInactive" class="alert">
      <strong>Consultant désactivé</strong> : ses versions restent lisibles, mais aucune ne se crée,
      ne se modifie, ne se duplique ni ne se partage.
    </p>
    <div v-if="content" class="record">
      <section class="record__versions" aria-labelledby="versions-title">
        <h2 id="versions-title">Versions et partages</h2>
        <IssuedLinksNotice :actions="shareActions" />
        <VersionCard
          v-for="version in versions"
          :key="version.id"
          :version="version"
          :shares="sharesOf(version)"
          :can-write="canWrite"
          :actions="shareActions"
          @mark="mark(version.id, $event)"
          @duplicate="showNaming('duplicate', version)"
          @rename="showNaming('rename', version)"
          @archive="show({ name: 'archive', version })"
          @delete="show({ name: 'delete', version })"
        />
        <div v-if="versions.length === 0" class="card empty">
          <p>Aucune version pour {{ name }}.</p>
          <button v-if="canWrite" type="button" class="btn" @click="creation.start({ id, name })">
            <FilePlus aria-hidden="true" :size="16" />Créer la première
          </button>
        </div>
      </section>
      <aside class="card record__brief" aria-labelledby="brief-title">
        <h2 id="brief-title">En bref</h2>
        <p v-if="content.years_of_experience !== null">
          <strong>{{ countOf(content.years_of_experience, 'an', 'ans') }}</strong> d’expérience
        </p>
        <SkillBadges v-if="skills.length" :skills="skills" :max="Infinity" />
        <p v-if="master" class="hint">
          {{ freshnessText(master.updated_at, master.confirmed_at ?? null, now) }}
        </p>
        <p v-if="freshAt && isStale(freshAt, now, staleDays)">
          <span class="badge badge--warning">À mettre à jour</span>
        </p>
      </aside>
    </div>

    <VersionCreateDialog :creation="creation" />
    <ShareDialogs :actions="shareActions" />
    <VersionNameDialog
      :open="dialog?.name === 'duplicate'"
      title="Dupliquer la version"
      confirm-label="Dupliquer et modifier"
      :confirm-icon="CopyPlus"
      hint="La version d’origine et ses accès ne changent pas."
      :name="`${dialog?.version.name}, copie`"
      :client="dialog?.version.client ?? null"
      :clients="clients"
      :pending="pending"
      :error="dialogError"
      @submit="duplicate"
      @close="close"
    />
    <VersionNameDialog
      :open="dialog?.name === 'rename'"
      title="Renommer la version"
      confirm-label="Renommer"
      :confirm-icon="PenLine"
      :name="dialog?.version.name ?? ''"
      :client="dialog?.version.client ?? null"
      :clients="editable ? clients : undefined"
      :pending="pending"
      :error="dialogError"
      @submit="rename"
      @close="close"
    />
    <VersionArchiveDialog
      :open="dialog?.name === 'archive'"
      :name="dialog?.version.name ?? ''"
      :shares="dialog ? sharesOf(dialog.version) : []"
      :pending="pending"
      :error="dialogError"
      @confirm="confirm((id) => updateVersion(id, { status: 'archived' }), 'Version archivée')"
      @cancel="close"
    />
    <VersionDeleteDialog
      :open="dialog?.name === 'delete'"
      :name="dialog?.version.name ?? ''"
      :pending="pending"
      :error="dialogError"
      @confirm="confirm(deleteVersion, 'Version supprimée')"
      @cancel="close"
    />
  </section>
</template>

<style scoped lang="scss">
.record {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20.625rem;
  gap: 1.25rem;
  align-items: start;

  @media (width <= 67.5rem) {
    grid-template-columns: minmax(0, 1fr);
  }

  h2 {
    margin: 0;
    font-size: 1.125rem;
  }

  &__versions,
  &__brief {
    display: grid;
    gap: 0.875rem;
  }

  &__brief {
    margin: 0;

    p {
      margin: 0;
    }
  }
}

.empty p {
  margin: 0 0 0.625rem;

  &:last-child {
    margin: 0;
  }
}
</style>
