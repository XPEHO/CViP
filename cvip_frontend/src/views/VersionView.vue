<script setup lang="ts">
/** Commercial version of a CV: edited section by section beside the CV the client will read; once sent, archived or out of reach of the user, only read, with its shares. */
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Archive,
  CircleCheckBig,
  CopyPlus,
  Download,
  Eye,
  PenLine,
  Redo2,
  Save,
  Send,
  Trash2,
  Undo2,
} from '@lucide/vue'
import { getClient, listAllClients } from '@/api/clients/clients.api'
import type { ClientContact } from '@/api/clients/clients.api'
import {
  deleteVersion,
  duplicateVersion,
  getVersion,
  updateVersion,
  versionPdf,
} from '@/api/cv/cv.api'
import type { CvVersion, VersionChanges } from '@/api/cv/cv.api'
import { createShare, listShares } from '@/api/shares/shares.api'
import type { NewShare, Share } from '@/api/shares/shares.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import ActionNotice from '@/components/ActionNotice.vue'
import CvSheet from '@/components/CvSheet.vue'
import IssuedLinksNotice from '@/components/IssuedLinksNotice.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import ShareCard from '@/components/ShareCard.vue'
import ShareDialog from '@/components/ShareDialog.vue'
import ShareDialogs from '@/components/ShareDialogs.vue'
import UnsavedChangesDialog from '@/components/UnsavedChangesDialog.vue'
import VersionArchiveDialog from '@/components/VersionArchiveDialog.vue'
import VersionDeleteDialog from '@/components/VersionDeleteDialog.vue'
import VersionGapsDialog from '@/components/VersionGapsDialog.vue'
import VersionNameDialog from '@/components/VersionNameDialog.vue'
import VersionReadingNotice from '@/components/VersionReadingNotice.vue'
import VersionWorkspace from '@/components/VersionWorkspace.vue'
import type { WorkspaceTab } from '@/components/VersionWorkspace.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useDraftHistory } from '@/composables/useDraftHistory'
import { useDraftPreview } from '@/composables/useDraftPreview'
import { useDraftShortcuts } from '@/composables/useDraftShortcuts'
import { useShareActions } from '@/composables/useShareActions'
import { useToast } from '@/composables/useToast'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'
import { useAsked } from '@/composables/useAsked'
import { useVersionGaps } from '@/composables/useVersionGaps'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { countOf } from '@/services/text'
import { drawnSections } from '@/services/version-draft'
import type { EditorSection, VersionDraft } from '@/services/version-draft'
import { useSessionStore } from '@/stores/session'
import { downloadFile } from '@/utils/download'

// Loaded apart: its text editor is of no use to those who only read the version.
const VersionPanel = defineAsyncComponent(() => import('@/components/VersionPanel.vue'))

const props = defineProps<{ id: string }>()
const router = useRouter()
const session = useSessionStore()
const toast = useToast()
const { status, pending, attempt } = useActionStatus()

const version = ref<CvVersion | null>(null)
const shares = ref<Share[]>([])
const { draft, dirty, canUndo, canRedo, reset, edit, undo, redo, markSaved } =
  useDraftHistory<VersionDraft>()
const preview = useDraftPreview(() => props.id, draft)
const gaps = useVersionGaps(() => props.id, draft)

const canEdit = computed(() => session.can('writeVersions'))
const consultantInactive = computed(() => version.value?.consultant_active === false)
/** Whether the version takes changes from this user: they write versions and its consultant is still active. */
const canWrite = computed(() => canEdit.value && !consultantInactive.value)
const sent = computed(() => version.value?.status === 'sent')
const archived = computed(() => version.value?.status === 'archived')
/** Whether the content still changes: once the version is sent, the client keeps what was sent. */
const editable = computed(() => canWrite.value && !sent.value && !archived.value)
/** Whether changes would be lost. */
const unsaved = computed(() => editable.value && dirty.value)

const tab = ref<WorkspaceTab>('panel')
const openSection = ref<EditorSection | null>('skills')
const pages = ref<number | null>(null)
const panel = ref<{ reveal: (section: EditorSection) => Promise<void> } | null>(null)
const sheet = ref<InstanceType<typeof CvSheet> | null>(null)

/** Loads the version, its rendering, its shares and its differences with the master CV. */
async function load(): Promise<void> {
  const loading = attempt(async () => {
    const [loaded, list] = await Promise.all([getVersion(props.id), listShares(props.id)])
    version.value = loaded
    shares.value = list
    reset({ content: loaded.content, layout: loaded.layout, settled: [] })
    await gaps.load(loaded.outdated)
  })
  await Promise.all([preview.load(), loading])
}
onMounted(load)
// The home page sends here to settle the differences.
useAsked(
  (what) => what === 'ecarts' && gaps.count.value > 0 && show('gaps'),
  () => gaps.loaded.value,
)

// Changes of the draft.

/** Takes a change of the draft, with a message that undoes it when there is one. */
function change(next: VersionDraft, message?: string, field?: string): void {
  // The message on screen would undo this change instead of its own.
  toast.dismiss()
  edit(next, field)
  if (message) toast.show(message, undo)
}

/** Section picked on the CV before the panel was there to show it. */
let awaited: EditorSection | null = null

/** Opens a section picked on the CV and brings the panel to it, at once or when it arrives. */
async function pick(section: EditorSection): Promise<void> {
  openSection.value = section
  tab.value = 'panel'
  if (panel.value) await panel.value.reveal(section)
  else awaited = section
}
watch(panel, async (shown) => {
  if (!shown || !awaited) return
  const section = awaited
  awaited = null
  await shown.reveal(section)
})

/** Brings the CV to the section opened in the panel. */
function follow(section: EditorSection | null): void {
  openSection.value = section
  if (section) sheet.value?.scrollTo(section)
}
watch(tab, async (shown) => {
  if (shown !== 'sheet' || !openSection.value || !editable.value) return
  await nextTick()
  sheet.value?.scrollTo(openSection.value)
})

/** Sends changes of the version, those of the draft included when asked. */
async function send(values: VersionChanges, withDraft: boolean): Promise<void> {
  const current = withDraft ? draft.value : null
  const saved = await updateVersion(props.id, {
    ...(current && {
      content: current.content,
      layout: current.layout,
      settled_gaps: current.settled,
    }),
    ...values,
  })
  // What is typed stays as typed: the fields would lose their cursor to the same text, tidied by the server.
  if (current) {
    markSaved(current, { ...current, settled: [] })
    gaps.forget(current.settled)
  }
  version.value = saved
}

/** Saves the draft; returns whether it was. */
const save = (): Promise<boolean> => attempt(() => send({}, true))

/** Saves the draft ahead of an action on the stored version; returns whether the action can go on. */
const saveFirst = async (): Promise<boolean> => !unsaved.value || (await save())

/** Saves the draft and says so. */
async function saveNow(): Promise<void> {
  if (!unsaved.value || pending.value || !(await save())) return
  toast.show('Version enregistrée')
  // The master CV may have changed while the version was edited; what is shown stays if this fails.
  await gaps.load(version.value?.outdated).catch(() => undefined)
}

/** Goes back one change; the message on screen, which offers to undo that same change, goes with it. */
function goBack(): void {
  toast.dismiss()
  undo()
}

/** Puts back the last change undone. */
function goForth(): void {
  toast.dismiss()
  redo()
}

const { asking, stay, leave, saveAndLeave } = useUnsavedChanges(() => unsaved.value)
useDraftShortcuts({
  // Behind an open window, the page changes no more.
  enabled: () => editable.value && !dialog.value && !shareActions.dialog && !asking.value,
  save: () => saveNow(),
  undo: () => goBack(),
  redo: () => goForth(),
})

// Windows, one at a time.

/** Window over the page; those of the shares are apart. */
type DialogName = 'gaps' | 'client-view' | 'share' | 'duplicate' | 'rename' | 'archive' | 'delete'
const dialog = ref<DialogName | null>(null)
/** Whether a window is the one open. */
const isOpen = (name: DialogName): boolean => dialog.value === name

/** Opens a window, without the message of what was done before. */
function show(next: DialogName): void {
  status.value = null
  dialog.value = next
}

/** Closes the window. */
function close(): void {
  dialog.value = null
  status.value = null
}

/** Error of the action asked in the window open, `null` when there is none. */
const dialogError = computed(() => (status.value?.kind === 'error' ? status.value.text : null))

const clients = ref<{ id: string; name: string }[]>([])
/** Opens a window that offers clients, once they are loaded. */
async function showWithClients(name: 'duplicate' | 'rename' | 'share'): Promise<void> {
  const loaded = await attempt(async () => {
    clients.value = await listAllClients()
  })
  if (loaded) show(name)
}

/** Whether sharing still lets a client be attached: none yet, and a version that still changes. */
const clientToChoose = computed(() => editable.value && !version.value?.client)

const contacts = ref<ClientContact[]>([])
/** Client whose contacts are wanted: a late answer for another one is dropped. */
let contactsOf: string | null = null

/** Reads the contacts to offer as recipients; a failure leaves the recipients to be typed. */
async function loadContacts(clientId: string | null): Promise<void> {
  contactsOf = clientId
  contacts.value = []
  if (!clientId) return
  const loaded = await getClient(clientId).then(
    (client) => client.contacts,
    () => [],
  )
  if (contactsOf === clientId) contacts.value = loaded
}

/** Opens the sharing window, the contacts of the client already there. */
async function showSharing(): Promise<void> {
  await loadContacts(version.value?.client?.id ?? null)
  if (clientToChoose.value) await showWithClients('share')
  else show('share')
}

/** Decides a difference in the draft; the window closes with the last one. `tiles` names those that leave. */
function decide(next: VersionDraft, done: string, tiles = ''): void {
  change(next)
  if (gaps.count.value > 0) {
    status.value = { kind: 'success', text: `${done}${tiles}` }
    return
  }
  close()
  toast.show(`Cette version est à jour${tiles}`, undo)
}

/** Takes differences from the master CV into the draft. */
async function takeGaps(ids: string[]): Promise<void> {
  const current = draft.value
  if (!current) return
  const taken = await attempt(async () => {
    const { draft: next, lost } = await gaps.take(current, ids)
    const tiles = lost.length ? `, ${lost.join(', ')} hors du haut du CV` : ''
    decide(next, ids.length > 1 ? 'Écarts repris' : 'Écart repris', tiles)
  })
  // The master CV may have changed since: what is shown is read again, the message staying.
  if (!taken) await gaps.load(true).catch(() => undefined)
}

/** Keeps the side of the version of some differences. */
function keepGaps(ids: string[]): void {
  if (draft.value) decide(gaps.keep(draft.value, ids), 'Votre version est gardée')
}

/** Marks the version as ready to be shared, or as a draft again. */
async function mark(next: 'draft' | 'ready'): Promise<void> {
  const previous = next === 'ready' ? 'draft' : 'ready'
  if (!(await attempt(() => send({ status: next }, false)))) return
  toast.show(next === 'ready' ? 'Version prête à partager' : 'Version repassée en brouillon', () =>
    attempt(() => send({ status: previous }, false)),
  )
}

/** Downloads the PDF of the version, its changes saved first. */
async function downloadPdf(): Promise<void> {
  const saves = unsaved.value
  if (!(await saveFirst())) return
  const done = await attempt(async () => {
    downloadFile(await versionPdf(props.id), `${version.value?.name ?? 'cv'}.pdf`)
  })
  if (done) toast.show(saves ? 'Version enregistrée, puis PDF préparé' : 'PDF préparé')
}

/** Changes the name of the version, and its client. */
async function rename(values: VersionChanges): Promise<void> {
  if (!(await attempt(() => send(values, false)))) return
  close()
  toast.show('Version renommée')
}

/** Duplicates the version, its changes saved first, and opens the copy. */
async function duplicate(values: { name?: string; client_id?: string | null }): Promise<void> {
  if (!(await saveFirst())) return
  let copy = null as CvVersion | null
  await attempt(async () => {
    copy = await duplicateVersion(props.id, values)
  })
  if (!copy) return
  close()
  await router.push({ name: RouteName.Version, params: { id: copy.id } })
  toast.show('Copie créée')
}

/** Reads the shares again; the version stays on screen if this fails. */
const loadShares = (): Promise<boolean> =>
  attempt(async () => {
    shares.value = await listShares(props.id)
  })
const shareActions = useShareActions(loadShares)

/** Creates the links of the recipients, the changes and the chosen client saved first. */
async function share(values: NewShare, clientId: string | null): Promise<void> {
  const ready = clientId
    ? await attempt(() => send({ client_id: clientId }, unsaved.value))
    : await saveFirst()
  if (!ready) return
  const done = await attempt(async () => {
    const { recipients } = await createShare(props.id, values)
    close()
    shareActions.give(recipients)
  })
  if (!done) return
  if (version.value) version.value = { ...version.value, status: 'sent' }
  await loadShares()
}

/** Goes to the versions of the consultant. */
const backToConsultant = () =>
  router.push({
    name: RouteName.ConsultantVersions,
    params: { id: version.value?.consultant_id ?? '' },
  })

/** Archives the version, its changes saved with it, and goes back to the consultant. */
async function archive(): Promise<void> {
  if (!(await attempt(() => send({ status: 'archived' }, unsaved.value)))) return
  close()
  await backToConsultant()
  toast.show('Version archivée')
}

/** Deletes the version for good and goes back to the consultant. */
async function remove(): Promise<void> {
  if (!(await attempt(() => deleteVersion(props.id)))) return
  close()
  await backToConsultant()
  toast.show('Version supprimée')
}

const person = computed(() => (version.value ? fullName(version.value.content) : ''))
const readSections = computed(() => (draft.value ? drawnSections(draft.value) : []))

/** Actions of the menu while the version is edited. */
const editActions = computed<MenuAction[]>(() => [
  version.value?.status === 'ready'
    ? { label: 'Repasser en brouillon', icon: Undo2, run: () => mark('draft') }
    : { label: 'Marquer comme prête', icon: CircleCheckBig, run: () => mark('ready') },
  { label: 'Voir comme le client', icon: Eye, run: () => show('client-view') },
  { label: 'Télécharger le PDF', icon: Download, run: downloadPdf },
  { label: 'Dupliquer', icon: CopyPlus, run: () => showWithClients('duplicate') },
  { label: 'Renommer ou changer de client', icon: PenLine, run: () => showWithClients('rename') },
  { label: 'Archiver', icon: Archive, danger: true, run: () => show('archive') },
])
/** Actions of the menu once the version is sent or archived. */
const frozenActions = computed<MenuAction[]>(() => [
  ...(sent.value
    ? [
        {
          label: 'Partager à d’autres destinataires',
          icon: Send,
          run: showSharing,
        },
      ]
    : []),
  { label: 'Télécharger le PDF', icon: Download, run: downloadPdf },
  { label: 'Renommer', icon: PenLine, run: () => show('rename') },
  ...(archived.value
    ? [
        {
          label: 'Supprimer définitivement',
          icon: Trash2,
          danger: true,
          run: () => show('delete'),
        },
      ]
    : []),
])
</script>

<template>
  <template v-if="version && draft">
    <VersionWorkspace
      v-model:tab="tab"
      :version="version"
      :pages="pages"
      :panel-label="editable ? 'Modifier' : 'Partages'"
    >
      <template v-if="editable" #state>
        <span :class="['state', { 'state--dirty': dirty }]">{{
          dirty ? 'Modifications non enregistrées' : 'Enregistré'
        }}</span>
      </template>
      <template #actions>
        <template v-if="editable">
          <button
            type="button"
            class="btn btn--icon"
            aria-label="Annuler la dernière action"
            title="Annuler la dernière action (Ctrl+Z)"
            :disabled="!canUndo"
            @click="goBack"
          >
            <Undo2 aria-hidden="true" :size="18" />
          </button>
          <button
            type="button"
            class="btn btn--icon"
            aria-label="Rétablir"
            title="Rétablir (Ctrl+Y)"
            :disabled="!canRedo"
            @click="goForth"
          >
            <Redo2 aria-hidden="true" :size="18" />
          </button>
          <button type="button" class="btn" :disabled="!dirty || pending" @click="saveNow">
            <Save aria-hidden="true" :size="16" />Enregistrer
          </button>
          <button type="button" class="btn btn--primary" @click="showSharing">
            <Send aria-hidden="true" :size="16" />Partager
          </button>
          <ActionMenu label="Autres actions" :actions="editActions" />
        </template>
        <template v-else-if="canWrite">
          <button type="button" class="btn btn--primary" @click="showWithClients('duplicate')">
            <CopyPlus aria-hidden="true" :size="16" />Dupliquer pour modifier
          </button>
          <button v-if="!archived" type="button" class="btn" @click="show('archive')">
            <Archive aria-hidden="true" :size="16" />Archiver
          </button>
          <ActionMenu label="Autres actions" :actions="frozenActions" />
        </template>
        <button v-else type="button" class="btn" @click="downloadPdf">
          <Download aria-hidden="true" :size="16" />Télécharger le PDF
        </button>
      </template>

      <template v-if="(status && !dialog) || preview.failed.value" #notices>
        <output v-if="status && !dialog" :class="`message message--${status.kind}`">{{
          status.text
        }}</output>
        <output v-if="preview.failed.value" class="alert">
          Le CV affiché n’est pas à jour : son aperçu n’a pas pu être préparé.
        </output>
      </template>

      <template #panel>
        <ActionNotice
          v-if="gaps.count.value"
          action-label="Voir les écarts"
          :icon="Eye"
          @act="show('gaps')"
        >
          <strong>Le CV maître a changé.</strong>
          {{ countOf(gaps.count.value, 'écart', 'écarts') }} avec cette version.
          <template v-if="canWrite && !editable">Une copie pourra les reprendre.</template>
        </ActionNotice>
        <VersionPanel
          v-if="editable"
          ref="panel"
          :open="openSection"
          :draft="draft"
          @update:open="follow"
          @change="change"
        />
        <template v-else>
          <VersionReadingNotice
            :status="version.status"
            :consultant-inactive="consultantInactive"
            :can-edit="canEdit"
          />
          <IssuedLinksNotice :actions="shareActions" />
          <p v-if="shares.length === 0" class="hint">Cette version n’a jamais été partagée.</p>
          <ShareCard
            v-for="item in shares"
            :key="item.id"
            :share="item"
            :version="version.name"
            :client="version.client?.name ?? null"
            :actions="canWrite && !archived ? shareActions : undefined"
          >
            <template #title>{{ person }}, {{ version.name }}</template>
          </ShareCard>
        </template>
      </template>

      <template #sheet>
        <CvSheet
          ref="sheet"
          :html="preview.html.value"
          title="Aperçu de la version"
          :clickable="editable"
          :selected="editable ? openSection : null"
          @pick="pick"
          @pages="pages = $event"
        />
      </template>
    </VersionWorkspace>

    <VersionGapsDialog
      :open="isOpen('gaps')"
      :sections="gaps.sections.value"
      :readonly="!editable"
      :pending="pending"
      :message="isOpen('gaps') ? status : null"
      @take="takeGaps"
      @keep="keepGaps"
      @close="close"
    />
    <ModalDialog
      :open="isOpen('client-view')"
      title="Voir comme le client"
      layout="wide"
      @close="close"
    >
      <CvSheet
        v-if="isOpen('client-view')"
        :html="preview.html.value"
        title="CV vu par le client"
      />
      <template #actions>
        <button type="button" class="btn" data-autofocus @click="close">Fermer</button>
      </template>
    </ModalDialog>
    <ShareDialog
      :open="isOpen('share')"
      :client="version.client?.name ?? null"
      :clients="clientToChoose ? clients : undefined"
      :contacts="contacts"
      :person="draft.layout.anonymized ? null : person"
      :sections="readSections"
      :dirty="unsaved"
      :freezes="editable"
      :pending="pending"
      :error="dialogError"
      @choose-client="loadContacts"
      @submit="share"
      @close="close"
    />
    <ShareDialogs :actions="shareActions" />
    <VersionNameDialog
      :open="isOpen('duplicate')"
      title="Dupliquer la version"
      :confirm-label="unsaved ? 'Enregistrer et dupliquer' : 'Dupliquer et modifier'"
      :confirm-icon="unsaved ? Save : CopyPlus"
      hint="La version d’origine et ses accès ne changent pas."
      :name="`${version.name}, copie`"
      :client="version.client"
      :clients="clients"
      :pending="pending"
      :error="dialogError"
      @submit="duplicate"
      @close="close"
    />
    <VersionNameDialog
      :open="isOpen('rename')"
      title="Renommer la version"
      confirm-label="Renommer"
      :confirm-icon="PenLine"
      :name="version.name"
      :client="version.client"
      :clients="editable ? clients : undefined"
      :pending="pending"
      :error="dialogError"
      @submit="rename"
      @close="close"
    />
    <VersionArchiveDialog
      :open="isOpen('archive')"
      :name="version.name"
      :shares="shares"
      :pending="pending"
      :error="dialogError"
      @confirm="archive"
      @cancel="close"
    />
    <VersionDeleteDialog
      :open="isOpen('delete')"
      :name="version.name"
      :pending="pending"
      :error="dialogError"
      @confirm="remove"
      @cancel="close"
    />
    <UnsavedChangesDialog
      :open="asking"
      :pending="pending"
      @stay="stay"
      @leave="leave"
      @save="saveAndLeave(save, null)"
    />
  </template>
  <section v-else class="page">
    <output v-if="status" class="message message--error">{{ status.text }}</output>
  </section>
</template>

<style scoped lang="scss">
.state {
  &--dirty {
    color: var(--color-warning);
    font-weight: 700;
  }

  // No room for it on a phone, where « Enregistrer » is only active with something to save: still read aloud.
  @media (width <= 40rem) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
</style>
