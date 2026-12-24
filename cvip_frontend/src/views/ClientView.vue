<script setup lang="ts">
/** Sheet of a client, beside the list or unfolded in it: its projects, contacts, shares and account data, edition and archiving. */
import { computed, ref, watch } from 'vue'
import { Archive, Pencil, Trash2, Undo2, Plus, ArchiveRestore } from '@lucide/vue'
import {
  addClientContact,
  archiveClient,
  getClient,
  removeClientContact,
  restoreClient,
  updateClient,
  updateClientContact,
} from '@/api/clients/clients.api'
import type { Client, ClientContact, ClientValues, ContactValues } from '@/api/clients/clients.api'
import { listProjects } from '@/api/projects/projects.api'
import type { ProjectPage } from '@/api/projects/projects.api'
import { listAllShares } from '@/api/shares/shares.api'
import type { ListedShare } from '@/api/shares/shares.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import ClientAccount from '@/components/ClientAccount.vue'
import ClientContactList from '@/components/ClientContactList.vue'
import ClientDialog from '@/components/ClientDialog.vue'
import ClientProjects from '@/components/ClientProjects.vue'
import ClientShares from '@/components/ClientShares.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ContactDialog from '@/components/ContactDialog.vue'
import SegmentedChoice from '@/components/SegmentedChoice.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useClientOptions } from '@/composables/useClientOptions'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{
  id: string
  /** Element of the list, under the row of the client, where the sheet unfolds; absent beside or after the list. */
  place?: HTMLElement | null
}>()
const emit = defineEmits<{
  /** What the list shows of the client has changed. */
  changed: []
  /** The client was archived: the page offers to undo it, for the sheet may be gone by then. */
  archived: [clientId: string]
  loaded: []
  createProject: [clientId: string]
}>()
/** Part of the sheet on screen; the list keeps it from one client to the next. */
const tab = defineModel<string>('tab', { default: 'projects' })

const session = useSessionStore()
const toast = useToast()
const { status, pending, refusal, attempt } = useActionStatus()
const { sectors, owners, loadSectors, loadOwners } = useClientOptions()
const client = ref<Client | null>(null)
/** Whether a sheet is being read, its projects and its shares included. */
const loading = ref(false)
/** Latest projects of the client; `null` until loaded, or when they could not be. */
const projects = ref<ProjectPage | null>(null)
/** Shares of its versions; `null` until loaded, or when they could not be. */
const shares = ref<ListedShare[] | null>(null)
const editing = ref(false)
/** Contact window: open on a new contact (`contact` absent) or on an existing one. */
const contactForm = ref<{ contact?: ClientContact } | null>(null)
const removing = ref<ClientContact | null>(null)
const archiving = ref(false)

const archived = computed(() => client.value?.archived_at != null)
/** Whether the sheet on screen is still the one of the client left. */
const outdated = computed(() => client.value?.id !== props.id)
const windowOpen = computed(() => editing.value || contactForm.value !== null)

const tabs = computed(() => [
  ...(session.can('manageProjects') ? [{ value: 'projects', label: 'Projets' }] : []),
  { value: 'contacts', label: 'Contacts' },
  ...(session.can('writeVersions') ? [{ value: 'shares', label: 'Partages' }] : []),
  { value: 'account', label: 'Fiche' },
])
const shownTab = computed(() =>
  tabs.value.some(({ value }) => value === tab.value) ? tab.value : 'contacts',
)

/** How the CVs name the client, in a sentence. */
const citation = computed(() => {
  if (!client.value) return ''
  const { citation_rule, anonymized_label } = client.value
  if (citation_rule === 'citable') return 'le nom du client est affiché.'
  if (citation_rule === 'not_citable') return 'ce client n’est jamais nommé.'
  return `« ${anonymized_label} » remplace le nom.`
})

/** Rarer actions of the sheet. */
const menu: MenuAction[] = [
  { label: 'Archiver ce client', icon: Archive, danger: true, run: () => (archiving.value = true) },
]

/** Closes every window without saving. */
function closeWindows(): void {
  editing.value = false
  contactForm.value = null
  removing.value = null
  archiving.value = false
}

/** Loads the sheet, shown without waiting for its projects and shares; the answer for a client left meanwhile is ignored. */
async function load(): Promise<void> {
  closeWindows()
  loading.value = true
  const { id } = props
  const shown = getClient(id).then((sheet) => {
    if (id !== props.id) return
    client.value = sheet
    projects.value = null
    shares.value = null
    emit('loaded')
  })
  /** Reads a part of the sheet, put on it once it is shown. */
  const part = async <T,>(read: Promise<T>, fill: (found: T) => void): Promise<void> => {
    const [found] = await Promise.all([read, shown])
    if (id === props.id) fill(found)
  }
  await attempt(async () => {
    const parts = await Promise.allSettled([
      shown,
      session.can('manageProjects') &&
        part(listProjects({ client_id: id }), (page) => (projects.value = page)),
      session.can('writeVersions') &&
        part(
          listAllShares({ client_id: id, include_ended: true }),
          (found) => (shares.value = found),
        ),
    ])
    const failed = parts.find((result) => result.status === 'rejected')
    if (failed && id === props.id) throw failed.reason
  })
  if (id !== props.id) return
  loading.value = false
  if (outdated.value) client.value = null
}

/** Opens a window on the sheet, free of the refusal of an earlier one. */
function openContact(contact?: ClientContact): void {
  status.value = null
  contactForm.value = contact ? { contact } : {}
}

/** Opens the window of the sheet once its choices are loaded. */
async function startEditing(): Promise<void> {
  const { id } = props
  const ready = await attempt(async () => {
    await Promise.all([loadSectors(), loadOwners()])
  })
  if (ready && id === props.id) editing.value = true
}

/** Brings the sheet up to date after a refusal that shows it is out of date: the client was archived or is gone. */
async function resync(id: string): Promise<void> {
  // The answer may come for a client left since.
  if (id !== client.value?.id) return
  const code = status.value?.code
  if (code === 'CLIENT_NOT_FOUND') {
    client.value = null
    closeWindows()
    emit('changed')
  } else if (code === 'CLIENT_ARCHIVED') {
    try {
      const sheet = await getClient(id)
      if (id !== client.value?.id) return
      client.value = sheet
      closeWindows()
      emit('changed')
    } catch {
      // The refusal stays on screen, the sheet as it was.
    }
  }
}

/** Saves the sheet; a refusal keeps the window open with its message. */
async function save(values: ClientValues): Promise<void> {
  const id = client.value?.id
  if (!id) return
  const saved = await attempt(async () => {
    const sheet = await updateClient(id, values)
    if (id === client.value?.id) client.value = sheet
  })
  if (!saved) return resync(id)
  editing.value = false
  toast.show('Client enregistré')
  emit('changed')
}

/** Archives the client on screen, or restores it. */
async function setArchived(archive: boolean): Promise<void> {
  archiving.value = false
  const id = client.value?.id
  if (!id) return
  const done = await attempt(async () => {
    update(await (archive ? archiveClient : restoreClient)(id))
  })
  if (!done) return resync(id)
  if (archive) {
    emit('archived', id)
    return
  }
  toast.show('Client restauré')
  emit('changed')
}

/** Shows the new state of the client, unless the sheet has moved on to another one. */
function update(sheet: Client): void {
  if (sheet.id === client.value?.id) client.value = sheet
}
defineExpose({ update })

/** Contacts by name, as the server returns them. */
const byName = (a: ClientContact, b: ClientContact): number => a.name.localeCompare(b.name, 'fr')

/** Adds or changes the contact of the open window; a refusal keeps it open with its message. */
async function saveContact(values: ContactValues): Promise<void> {
  const current = client.value
  const open = contactForm.value
  if (!current || !open) return
  const saved = await attempt(async () => {
    const contact = open.contact
      ? await updateClientContact(current.id, open.contact.id, values)
      : await addClientContact(current.id, values)
    current.contacts = [...current.contacts.filter((c) => c.id !== contact.id), contact].sort(
      byName,
    )
  })
  if (!saved) return resync(current.id)
  contactForm.value = null
  toast.show('Contact enregistré')
}

/** Deletes the contact the user confirmed. */
async function removeContact(): Promise<void> {
  const current = client.value
  const contact = removing.value
  removing.value = null
  if (!current || !contact) return
  const done = await attempt(async () => {
    await removeClientContact(current.id, contact.id)
    current.contacts = current.contacts.filter((c) => c.id !== contact.id)
  })
  if (!done) return resync(current.id)
  contactForm.value = null
  toast.show(`${contact.name} supprimé des contacts`)
}

watch(() => props.id, load, { immediate: true })
</script>

<template>
  <div>
    <!-- The windows stay here: an open one moved on the page would no longer be modal. -->
    <!-- eslint-disable vue/max-template-depth -- the Teleport adds a level that draws nothing. -->
    <Teleport :to="place" :disabled="!place">
      <output v-if="status && !windowOpen" :class="`message message--${status.kind}`">{{
        status.text
      }}</output>
      <p v-if="place && loading && outdated" class="empty">Chargement…</p>

      <!-- Nothing can be done on the sheet of a client left while the next one is read. -->
      <section
        v-if="client"
        :class="['sheet', place ? 'sheet--unfolded' : 'card']"
        aria-labelledby="client-name-title"
        :inert="outdated || undefined"
        :aria-busy="loading"
      >
        <div class="sheet__head">
          <div>
            <!-- The row above an unfolded sheet already gives the name and the sector. -->
            <h2 id="client-name-title" :class="{ 'visually-hidden': place }">{{ client.name }}</h2>
            <span class="entry-detail">{{
              [place ? null : client.sector_name, client.city].filter(Boolean).join(', ')
            }}</span>
          </div>
          <div class="actions">
            <span v-if="archived" class="badge badge--warning">Archivé</span>
            <button
              v-if="archived"
              class="btn"
              type="button"
              :disabled="pending"
              @click="setArchived(false)"
            >
              <ArchiveRestore aria-hidden="true" :size="16" />Restaurer
            </button>
            <button v-if="!archived" class="btn" type="button" @click="startEditing">
              <Pencil aria-hidden="true" :size="16" />Modifier
            </button>
            <ActionMenu v-if="!archived" label="Autres actions" :actions="menu" />
          </div>
        </div>

        <SegmentedChoice
          v-model="tab"
          legend="Rubrique du client"
          hide-legend
          :options="tabs"
          class="sheet__tabs"
        />

        <template v-if="shownTab === 'projects'">
          <ClientProjects
            v-if="projects"
            :client-id="client.id"
            :page="projects"
            :readonly="archived"
            @create="emit('createProject', client.id)"
          />
          <p v-else class="empty">
            {{ loading ? 'Chargement…' : 'Les projets n’ont pas pu être chargés.' }}
          </p>
        </template>
        <template v-else-if="shownTab === 'contacts'">
          <ClientContactList
            v-if="client.contacts.length"
            :contacts="client.contacts"
            :readonly="archived"
            @edit="openContact"
          />
          <p v-else class="empty">Aucun contact.</p>
          <p class="hint">
            Données personnelles : à ne conserver que pour les besoins de la relation commerciale.
          </p>
          <div v-if="!archived">
            <button class="btn" type="button" @click="openContact()">
              <Plus aria-hidden="true" :size="16" />Ajouter un contact
            </button>
          </div>
        </template>
        <template v-else-if="shownTab === 'shares'">
          <ClientShares v-if="shares" :shares="shares" />
          <p v-else class="empty">
            {{ loading ? 'Chargement…' : 'Les partages n’ont pas pu être chargés.' }}
          </p>
        </template>
        <ClientAccount v-else :client="client" />

        <p class="hint">Sur les CV : {{ citation }}</p>
      </section>
    </Teleport>
    <!-- eslint-enable vue/max-template-depth -->

    <ClientDialog
      v-if="client"
      :open="editing"
      :client="client"
      :sectors="sectors"
      :owners="owners"
      :pending="pending"
      :error="refusal"
      @save="save"
      @close="editing = false"
    />
    <ContactDialog
      v-if="client"
      :open="contactForm !== null"
      :contact="contactForm?.contact"
      :pending="pending"
      :error="refusal"
      @save="saveContact"
      @remove="removing = contactForm?.contact ?? null"
      @close="contactForm = null"
    />
    <ConfirmDialog
      v-if="client"
      :open="removing !== null"
      title="Supprimer ce contact ?"
      confirm-label="Supprimer le contact"
      :confirm-icon="Trash2"
      :cancel-icon="Undo2"
      @confirm="removeContact"
      @cancel="removing = null"
    >
      <p>
        <b>{{ removing?.name }}</b> et ses coordonnées sont effacés de la fiche {{ client.name }}.
      </p>
    </ConfirmDialog>
    <ConfirmDialog
      v-if="client"
      :open="archiving"
      title="Archiver ce client ?"
      confirm-label="Archiver"
      :confirm-icon="Archive"
      :cancel-icon="Undo2"
      cancel-label="Ne pas archiver"
      @confirm="setArchived(true)"
      @cancel="archiving = false"
    >
      <p>
        <b>{{ client.name }}</b> n’est plus proposé pour de nouveaux projets. Ses projets et ses
        partages restent consultables.
      </p>
    </ConfirmDialog>
  </div>
</template>

<style scoped lang="scss">
.sheet {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
      overflow-wrap: anywhere;
    }
  }

  &__tabs {
    justify-self: start;
    max-width: 100%;
  }

  .hint {
    margin: 0;
  }

  // Under another row than its own, the sheet of the client left would mislead.
  &--unfolded[inert] {
    display: none;
  }
}
</style>
