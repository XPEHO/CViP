<script setup lang="ts">
/** Commercial version of a CV: edited section by section beside the CV the client will read; once sent, archived or out of reach of the user, only read, with its shares. */
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { useRouter } from 'vue-router'
import {
  Archive,
  CircleMinus,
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
import { listAllClients } from '@/api/clients/clients.api'
import {
  createShare,
  deleteVersion,
  duplicateVersion,
  getVersion,
  listShares,
  revokeRecipient,
  revokeShare,
  updateVersion,
  versionPdf,
} from '@/api/cv/cv.api'
import type {
  CvVersion,
  IssuedLink,
  NewShare,
  Share,
  ShareRecipient,
  VersionChanges,
} from '@/api/cv/cv.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import ActionNotice from '@/components/ActionNotice.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvSheet from '@/components/CvSheet.vue'
import IssuedLinksDialog from '@/components/IssuedLinksDialog.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import ShareDialog from '@/components/ShareDialog.vue'
import UnsavedChangesDialog from '@/components/UnsavedChangesDialog.vue'
import VersionGapsDialog from '@/components/VersionGapsDialog.vue'
import VersionNameDialog from '@/components/VersionNameDialog.vue'
import VersionReadingNotice from '@/components/VersionReadingNotice.vue'
import VersionShares from '@/components/VersionShares.vue'
import VersionWorkspace from '@/components/VersionWorkspace.vue'
import type { WorkspaceTab } from '@/components/VersionWorkspace.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useDraftHistory } from '@/composables/useDraftHistory'
import { useDraftPreview } from '@/composables/useDraftPreview'
import { useToast } from '@/composables/useToast'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'
import { useVersionGaps } from '@/composables/useVersionGaps'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { openRecipients } from '@/services/share-text'
import { countOf } from '@/services/text'
import { drawnSections } from '@/services/version-draft'
import type { EditorSection, VersionDraft } from '@/services/version-draft'
import { useSessionStore } from '@/stores/session'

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

// Changes of the draft.

/** Takes a change of the draft, with a message that undoes it when there is one. */
function change(next: VersionDraft, message?: string, field?: string): void {
  // The message on screen would undo this change instead of its own.
  toast.dismiss()
  edit(next, field)
  if (message) toast.show(message, undo)
}

/** Opens a section picked on the CV and brings the panel to it. */
async function pick(section: EditorSection): Promise<void> {
  openSection.value = section
  tab.value = 'panel'
  await panel.value?.reveal(section)
}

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

/** Shortcuts of the page: save anywhere, undo and redo outside the fields, which undo their own typing. */
function onKeydown(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || !editable.value) return
  // Behind an open window, the page changes no more.
  if (dialog.value || asking.value) return
  const key = event.key.toLowerCase()
  if (key === 's') {
    event.preventDefault()
    void saveNow()
    return
  }
  const back = key === 'z' && !event.shiftKey
  const forth = key === 'y' || (key === 'z' && event.shiftKey)
  const target = event.target as HTMLElement
  const typing = target.matches('input:not([type=checkbox]), textarea') || target.isContentEditable
  if (typing || !(back || forth)) return
  event.preventDefault()
  if (back) goBack()
  else goForth()
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

const { asking, stay, leave, saveAndLeave } = useUnsavedChanges(() => unsaved.value)

// Windows, one at a time.

/** Window over the page; the ones that cut an access say whose. */
type Dialog =
  | {
      name:
        'gaps' | 'client-view' | 'share' | 'links' | 'duplicate' | 'rename' | 'archive' | 'delete'
    }
  | { name: 'revoke-recipient'; recipient: ShareRecipient }
  | { name: 'revoke-share'; share: Share }
const dialog = ref<Dialog | null>(null)
/** Whether a window is the one open. */
const isOpen = (name: Dialog['name']): boolean => dialog.value?.name === name

/** Opens a window, without the message of what was done before. */
function show(next: Dialog): void {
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
/** Opens the window that names the version, its clients loaded. */
async function showNaming(name: 'duplicate' | 'rename'): Promise<void> {
  const loaded = await attempt(async () => {
    clients.value = await listAllClients()
  })
  if (loaded) show({ name })
}

/** Decides a difference in the draft; the window closes with the last one. */
function decide(next: VersionDraft, done: string): void {
  change(next)
  if (gaps.count.value > 0) {
    status.value = { kind: 'success', text: done }
    return
  }
  close()
  toast.show('Cette version est à jour', undo)
}

/** Takes differences from the master CV into the draft. */
async function takeGaps(ids: string[]): Promise<void> {
  const current = draft.value
  if (!current) return
  const taken = await attempt(async () => {
    const { draft: next, lost } = await gaps.take(current, ids)
    const tiles = lost.length ? `, ${lost.join(', ')} hors du haut du CV` : ''
    decide(next, `${ids.length > 1 ? 'Écarts repris' : 'Écart repris'}${tiles}`)
  })
  // The master CV may have changed since: what is shown is read again, the message staying.
  if (!taken) await gaps.load(true).catch(() => undefined)
}

/** Keeps the side of the version of a difference. */
function keepGap(id: string): void {
  if (draft.value) decide(gaps.keep(draft.value, id), 'Votre version est gardée')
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
    const url = URL.createObjectURL(await versionPdf(props.id))
    const link = document.createElement('a')
    link.href = url
    link.download = `${version.value?.name ?? 'cv'}.pdf`
    link.click()
    URL.revokeObjectURL(url)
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

const issued = ref<IssuedLink[]>([])
/** Creates the links of the recipients, the changes saved first. */
async function share(values: NewShare): Promise<void> {
  if (!(await saveFirst())) return
  const done = await attempt(async () => {
    const { recipients } = await createShare(props.id, values)
    // Those of a former share stay until they are passed on: their passwords are shown nowhere else.
    issued.value = [...issued.value, ...recipients]
  })
  if (!done) return
  show({ name: 'links' })
  if (version.value) version.value = { ...version.value, status: 'sent' }
  await attempt(async () => {
    shares.value = await listShares(props.id)
  })
}

/** Forgets the links once they were passed on. */
function forgetLinks(): void {
  issued.value = []
  close()
}

/** Cuts an access, then reads the shares again. */
async function revoke(call: () => Promise<void>, done: string): Promise<void> {
  const ok = await attempt(async () => {
    await call()
    shares.value = await listShares(props.id)
  })
  if (!ok) return
  close()
  toast.show(done)
}

/** Cuts the access of the recipient named in the window. */
async function cutRecipient(): Promise<void> {
  if (dialog.value?.name !== 'revoke-recipient') return
  const { id } = dialog.value.recipient
  await revoke(() => revokeRecipient(id), 'Accès retiré')
}

/** Cuts every access of the share of the window. */
async function cutShare(): Promise<void> {
  if (dialog.value?.name !== 'revoke-share') return
  const { id } = dialog.value.share
  await revoke(() => revokeShare(id), 'Tous les accès sont retirés')
}

/** Number of links the window is about to cut. */
const cutLinks = computed(() =>
  dialog.value?.name === 'revoke-share'
    ? openRecipients([dialog.value.share], new Date()).length
    : 0,
)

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

/** Recipients whose access the archiving cuts. */
const cutNames = computed(() => {
  const names = openRecipients(shares.value, new Date()).map(({ name }) => name)
  return new Intl.ListFormat('fr').format(names)
})

const person = computed(() => (version.value ? fullName(version.value.content) : ''))
const readSections = computed(() => (draft.value ? drawnSections(draft.value) : []))

/** Actions of the menu while the version is edited. */
const editActions = computed<MenuAction[]>(() => [
  version.value?.status === 'ready'
    ? { label: 'Repasser en brouillon', icon: Undo2, run: () => mark('draft') }
    : { label: 'Marquer comme prête', icon: CircleCheckBig, run: () => mark('ready') },
  { label: 'Voir comme le client', icon: Eye, run: () => show({ name: 'client-view' }) },
  { label: 'Télécharger le PDF', icon: Download, run: downloadPdf },
  { label: 'Dupliquer', icon: CopyPlus, run: () => showNaming('duplicate') },
  { label: 'Renommer ou changer de client', icon: PenLine, run: () => showNaming('rename') },
  { label: 'Archiver', icon: Archive, danger: true, run: () => show({ name: 'archive' }) },
])
/** Actions of the menu once the version is sent or archived. */
const frozenActions = computed<MenuAction[]>(() => [
  ...(sent.value
    ? [
        {
          label: 'Partager à d’autres destinataires',
          icon: Send,
          run: () => show({ name: 'share' }),
        },
      ]
    : []),
  { label: 'Télécharger le PDF', icon: Download, run: downloadPdf },
  { label: 'Renommer', icon: PenLine, run: () => show({ name: 'rename' }) },
  ...(archived.value
    ? [
        {
          label: 'Supprimer définitivement',
          icon: Trash2,
          danger: true,
          run: () => show({ name: 'delete' }),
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
          <button type="button" class="btn btn--primary" @click="show({ name: 'share' })">
            <Send aria-hidden="true" :size="16" />Partager
          </button>
          <ActionMenu label="Autres actions" :actions="editActions" />
        </template>
        <template v-else-if="canWrite">
          <button type="button" class="btn btn--primary" @click="showNaming('duplicate')">
            <CopyPlus aria-hidden="true" :size="16" />Dupliquer pour modifier
          </button>
          <button v-if="!archived" type="button" class="btn" @click="show({ name: 'archive' })">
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
          @act="show({ name: 'gaps' })"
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
          <ActionNotice
            v-if="issued.length"
            action-label="Revoir les liens"
            :icon="Eye"
            @act="show({ name: 'links' })"
          >
            <strong>Liens à transmettre.</strong> Leurs mots de passe seront oubliés.
          </ActionNotice>
          <VersionShares
            :shares="shares"
            :title="`${person}, ${version.name}`"
            :client="version.client?.name ?? null"
            :can-revoke="canWrite"
            @revoke-recipient="show({ name: 'revoke-recipient', recipient: $event })"
            @revoke-share="show({ name: 'revoke-share', share: $event })"
          />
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
      @keep="keepGap"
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
      :person="draft.layout.anonymized ? null : person"
      :sections="readSections"
      :dirty="unsaved"
      :freezes="editable"
      :pending="pending"
      :error="dialogError"
      @submit="share"
      @close="close"
    />
    <IssuedLinksDialog :open="isOpen('links')" :links="issued" @done="forgetLinks" @close="close" />
    <VersionNameDialog
      :open="isOpen('duplicate')"
      title="Dupliquer la version"
      :confirm-label="unsaved ? 'Enregistrer et dupliquer' : 'Dupliquer et modifier'"
      :confirm-icon="CopyPlus"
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
    <ConfirmDialog
      :open="isOpen('archive')"
      title="Archiver cette version ?"
      confirm-label="Archiver"
      :confirm-icon="Archive"
      cancel-label="Ne pas archiver"
      :pending="pending"
      :error="dialogError"
      @confirm="archive"
      @cancel="close"
    >
      <p>
        « {{ version.name }} »
        <template v-if="cutNames"
          >est encore ouverte à <strong>{{ cutNames }}</strong>. Ces accès seront coupés.</template
        >
        <template v-else>n’est ouverte à personne en ce moment.</template>
      </p>
      <p>Vous pourrez toujours la relire et la dupliquer.</p>
    </ConfirmDialog>
    <ConfirmDialog
      :open="isOpen('delete')"
      title="Supprimer définitivement ?"
      confirm-label="Supprimer"
      :confirm-icon="Trash2"
      cancel-label="Garder la version"
      :pending="pending"
      :error="dialogError"
      @confirm="remove"
      @cancel="close"
    >
      <p>
        « {{ version.name }} » et l’historique de ses consultations seront effacés.
        <strong>Cette action ne s’annule pas.</strong>
      </p>
    </ConfirmDialog>
    <ConfirmDialog
      :open="isOpen('revoke-recipient')"
      title="Retirer cet accès ?"
      confirm-label="Retirer l’accès"
      :confirm-icon="CircleMinus"
      cancel-label="Garder l’accès"
      :pending="pending"
      :error="dialogError"
      @confirm="cutRecipient"
      @cancel="close"
    >
      <p v-if="dialog?.name === 'revoke-recipient'">
        <strong>{{ dialog.recipient.name }}</strong> ne pourra plus ouvrir « {{ version.name }} ».
        Les autres destinataires gardent leur accès.
      </p>
    </ConfirmDialog>
    <ConfirmDialog
      :open="isOpen('revoke-share')"
      title="Retirer tous les accès ?"
      confirm-label="Retirer tous les accès"
      :confirm-icon="CircleMinus"
      :pending="pending"
      :error="dialogError"
      @confirm="cutShare"
      @cancel="close"
    >
      <p>
        <strong>{{ cutLinks > 1 ? `Les ${cutLinks} liens` : 'Le lien' }}</strong> de «
        {{ version.name }} »
        <template v-if="version.client">pour {{ version.client.name }}</template>
        {{ cutLinks > 1 ? 'cesseront' : 'cessera' }} de fonctionner. C’est définitif : il faudra
        partager à nouveau.
      </p>
    </ConfirmDialog>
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
