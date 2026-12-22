<script setup lang="ts">
/** Sheet of a client: account data, contacts, projects, edition and archiving. */
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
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
import ClientAccount from '@/components/ClientAccount.vue'
import ClientContactList from '@/components/ClientContactList.vue'
import ClientForm from '@/components/ClientForm.vue'
import ClientProjects from '@/components/ClientProjects.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ContactForm from '@/components/ContactForm.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useClientOptions } from '@/composables/useClientOptions'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ id: string }>()

const session = useSessionStore()
const { status, pending, attempt } = useActionStatus()
const { sectors, owners, loadSectors, loadOwners } = useClientOptions()
const client = ref<Client | null>(null)
/** Latest projects of the client; `null` until loaded, or without the right to see them. */
const projects = ref<ProjectPage | null>(null)
const editing = ref(false)
/** Contact form: open on a new contact (`contact` absent) or on an existing one. */
const contactForm = ref<{ contact?: ClientContact } | null>(null)
const removing = ref<ClientContact | null>(null)
const account = ref<InstanceType<typeof ClientAccount> | null>(null)
const contactsHeading = ref<HTMLHeadingElement | null>(null)

const archived = computed(() => client.value?.archived_at != null)
const since = computed(() => (client.value ? new Date(client.value.created_at).getFullYear() : ''))

/** Puts the focus back on a heading once its form is gone, so the keyboard does not start over from the top. */
async function focusAfter(target: () => { focus: () => void } | null): Promise<void> {
  await nextTick()
  target()?.focus()
}

/** Closes the sheet form without saving. */
function closeEditor(): void {
  editing.value = false
  void focusAfter(() => account.value)
}

/** Closes the contact form without saving. */
function closeContactForm(): void {
  contactForm.value = null
  void focusAfter(() => contactsHeading.value)
}

/** Closes both forms without saving. */
function closeForms(): void {
  editing.value = false
  contactForm.value = null
}

/** Loads the sheet. */
async function load(): Promise<void> {
  closeForms()
  await attempt(async () => {
    await Promise.all([
      getClient(props.id).then((loaded) => (client.value = loaded)),
      session.can('manageProjects') &&
        listProjects({ client_id: props.id }).then((page) => (projects.value = page)),
    ])
  })
}

/** Opens the sheet form once its choices are loaded. */
async function startEditing(): Promise<void> {
  const ready = await attempt(async () => {
    await Promise.all([loadSectors(), loadOwners()])
  })
  if (ready) editing.value = true
}

/** Brings the sheet up to date after a refusal that shows it is out of date: the client was archived or is gone. */
async function resync(): Promise<void> {
  const code = status.value?.code
  if (code === 'CLIENT_NOT_FOUND') {
    client.value = null
    closeForms()
  } else if (code === 'CLIENT_ARCHIVED') {
    try {
      client.value = await getClient(props.id)
      closeForms()
    } catch {
      // The refusal stays on screen, the sheet as it was.
    }
  }
}

/** Saves the sheet; a refusal keeps the form open with its message. */
async function save(values: ClientValues): Promise<void> {
  const saved = await attempt(async () => {
    client.value = await updateClient(props.id, values)
  })
  if (saved) closeEditor()
  else await resync()
}

/** Archives or restores the client, and closes what cannot stay open on an archived sheet. */
async function setArchived(archive: boolean): Promise<void> {
  const done = await attempt(
    async () => {
      client.value = await (archive ? archiveClient : restoreClient)(props.id)
    },
    archive ? 'Client archivé.' : 'Client restauré.',
  )
  if (!done) await resync()
  else if (archive) closeForms()
}

/** Contacts by name, as the server returns them. */
const byName = (a: ClientContact, b: ClientContact): number => a.name.localeCompare(b.name, 'fr')

/** Adds or changes the contact of the open form; a refusal keeps the form open with its message. */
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
  if (saved) closeContactForm()
  else await resync()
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
  }, 'Contact supprimé.')
  if (done) await focusAfter(() => contactsHeading.value)
  else await resync()
}

watch(() => props.id, load, { immediate: true })
</script>

<template>
  <section class="page">
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <template v-if="client">
      <header class="page-header">
        <div>
          <nav class="page-header__eyebrow" aria-label="Fil d’Ariane">
            <RouterLink :to="{ name: RouteName.Clients }">Clients</RouterLink>
            /
            <span aria-current="page">{{ client.name }}</span>
          </nav>
          <h1>{{ client.name }}</h1>
          <p class="page-header__subtitle tags">
            <span v-if="client.sector_name" class="badge">{{ client.sector_name }}</span>
            <span v-if="client.city" class="badge">{{ client.city }}</span>
            <span class="badge">Client depuis {{ since }}</span>
            <span v-if="archived" class="badge badge--warning">Archivé</span>
          </p>
        </div>
        <div class="actions">
          <template v-if="!archived">
            <button v-if="!editing" class="btn" type="button" @click="startEditing">
              Modifier
            </button>
            <button class="btn" type="button" @click="setArchived(true)">Archiver</button>
          </template>
          <button v-else class="btn" type="button" @click="setArchived(false)">Restaurer</button>
        </div>
      </header>

      <p v-if="archived" class="alert">
        Ce client est archivé : il n’apparaît plus dans la liste et sa fiche ne se modifie plus.
        Restaurez-le pour reprendre la main.
      </p>

      <div class="panel-columns">
        <ClientForm
          v-if="editing"
          title="Modifier le client"
          submit-label="Enregistrer"
          :client="client"
          :sectors="sectors"
          :owners="owners"
          :pending="pending"
          @submit="save"
          @cancel="closeEditor"
        />
        <ClientAccount v-else ref="account" :client="client" />

        <section class="card contacts" aria-labelledby="contacts-title">
          <div class="contacts__head">
            <h2 id="contacts-title" ref="contactsHeading" tabindex="-1">Contacts</h2>
            <button
              v-if="!archived && !contactForm"
              class="btn btn--small"
              type="button"
              @click="contactForm = {}"
            >
              Ajouter un contact
            </button>
          </div>
          <p class="hint">
            Données personnelles : à ne conserver que pour les besoins de la relation commerciale.
          </p>
          <ContactForm
            v-if="contactForm"
            :key="contactForm.contact?.id ?? 'new'"
            :title="contactForm.contact ? 'Modifier le contact' : 'Nouveau contact'"
            :submit-label="contactForm.contact ? 'Enregistrer' : 'Ajouter le contact'"
            :contact="contactForm.contact"
            :pending="pending"
            @submit="saveContact"
            @cancel="closeContactForm"
          />
          <ClientContactList
            v-if="client.contacts.length > 0"
            :contacts="client.contacts"
            :readonly="archived"
            @edit="(contact) => (contactForm = { contact })"
            @remove="(contact) => (removing = contact)"
          />
          <p v-else-if="!contactForm">Aucun contact.</p>
        </section>
      </div>

      <ClientProjects
        v-if="projects"
        :client-id="client.id"
        :page="projects"
        :readonly="archived"
      />

      <ConfirmDialog
        :open="removing !== null"
        title="Supprimer ce contact ?"
        confirm-label="Supprimer"
        cancel-label="Garder"
        @confirm="removeContact"
        @cancel="removing = null"
      >
        <p>{{ removing?.name }} sera supprimé définitivement de la fiche de {{ client.name }}.</p>
      </ConfirmDialog>
    </template>
  </section>
</template>

<style scoped lang="scss">
.contacts {
  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;

    h2 {
      margin: 0;
    }
  }
}
</style>
