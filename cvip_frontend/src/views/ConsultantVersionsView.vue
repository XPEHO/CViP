<script setup lang="ts">
/** Consultant page for the commercial team: full-screen master CV preview, commercial versions and creation of a version. */
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  STATUS_LABELS,
  createVersion,
  getMasterCv,
  listVersions,
  previewMasterCv,
} from '@/api/cv/cv.api'
import type { CvContent, VersionSummary } from '@/api/cv/cv.api'
import CvPreviewButton from '@/components/CvPreviewButton.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import DataTable from '@/components/DataTable.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const session = useSessionStore()
const { status, attempt } = useActionStatus()

const master = ref<CvContent | null>(null)
const consultantInactive = ref(false)
const versions = ref<VersionSummary[]>([])
const name = ref('')

/** Loads the master CV and the versions, together. */
async function load(): Promise<void> {
  await attempt(async () => {
    const [cv, list] = await Promise.all([getMasterCv(props.id), listVersions(props.id)])
    master.value = cv.content
    consultantInactive.value = cv.consultant_active === false
    versions.value = list
  })
}

/** Creates a version from the master CV and opens it. */
async function create(): Promise<void> {
  await attempt(async () => {
    const version = await createVersion(props.id, { name: name.value })
    await router.push({ name: RouteName.Version, params: { id: version.id } })
  })
}

/** Rendering of the master CV, or `null` when it could not be loaded (the status says why). */
async function loadMaster(): Promise<string | null> {
  let html: string | null = null
  await attempt(async () => {
    html = await previewMasterCv(props.id)
  })
  return html
}

onMounted(load)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">
          <RouterLink :to="{ name: RouteName.Consultants }">Consultants</RouterLink>
        </p>
        <h1>{{ master ? `${master.first_name} ${master.last_name}` : 'Versions de CV' }}</h1>
        <p v-if="master?.job_title" class="page-header__subtitle">{{ master.job_title }}</p>
      </div>
      <CvPreviewButton label="Voir le CV maître" title="CV maître" :load="loadMaster" />
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <p v-if="consultantInactive" class="alert">
      <strong>Consultant désactivé</strong> : ses versions restent lisibles, mais aucune ne se crée,
      ne se modifie, ne se duplique ni ne se partage.
    </p>

    <h2>Versions commerciales</h2>
    <DataTable caption="Versions du CV">
      <template #head>
        <tr>
          <th scope="col">Version</th>
          <th scope="col">Statut</th>
          <th scope="col">Modifiée le</th>
        </tr>
      </template>
      <tr v-for="version in versions" :key="version.id">
        <td>
          <RouterLink :to="{ name: RouteName.Version, params: { id: version.id } }">{{
            version.name
          }}</RouterLink>
          <span v-if="version.outdated" class="badge badge--warning outdated"
            >CV maître modifié depuis</span
          >
        </td>
        <td>
          <span class="badge">{{ STATUS_LABELS[version.status] }}</span>
        </td>
        <td>{{ new Date(version.updated_at).toLocaleDateString('fr-FR') }}</td>
      </tr>
      <tr v-if="versions.length === 0">
        <td colspan="3">Aucune version pour l'instant.</td>
      </tr>
    </DataTable>
    <form
      v-if="session.can('writeVersions') && !consultantInactive"
      class="card actions create"
      @submit.prevent="create"
    >
      <label for="version-name">Nouvelle version</label>
      <input
        id="version-name"
        v-model="name"
        type="text"
        placeholder="Ex. AO Banque 2027"
        required
      />
      <button class="btn btn--primary" type="submit">Créer à partir du CV maître</button>
    </form>
  </section>
</template>

<style scoped lang="scss">
// Space between the version name and its badge, whatever the template whitespace.
.outdated {
  margin-left: 0.5rem;
}

h2 {
  margin: 1.5rem 0 0.75rem;
  font-size: 1.125rem;
}

.create {
  margin-top: 1rem;

  label {
    font-weight: 600;
  }

  input {
    flex: 1 1 14rem;
  }
}
</style>
