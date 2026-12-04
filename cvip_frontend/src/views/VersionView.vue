<script setup lang="ts">
/** Commercial version editor: title and summary rewritten, sections and entries shown or hidden, order, anonymization, preview and sharing. */
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  SECTION_LABELS,
  STATUS_LABELS,
  createShare,
  duplicateVersion,
  getVersion,
  listShares,
  previewVersion,
  revokeRecipient,
  revokeShare,
  updateVersion,
  versionPdf,
} from '@/api/cv/cv.api'
import type {
  CvSectionId,
  CvSkill,
  CvVersion,
  IssuedLink,
  NewShare,
  Share,
  VersionStatus,
} from '@/api/cv/cv.api'
import CvPreview from '@/components/CvPreview.vue'
import SharePanel from '@/components/SharePanel.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { RouteName } from '@/router/route-name'
import { moveItem } from '@/services/list'
import { MAX_FEATURED_SKILLS } from '@/services/skills'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ id: string }>()
const router = useRouter()
const session = useSessionStore()
const canEdit = computed(() => session.can('writeVersions'))
const { status, pending, attempt } = useActionStatus()

const version = ref<CvVersion | null>(null)
const preview = ref<string | null>(null)
const shares = ref<Share[]>([])
const issued = ref<IssuedLink[]>([])

const STATUSES = Object.keys(STATUS_LABELS) as VersionStatus[]

/** Loads the version, its preview and its shares, together. */
async function load(): Promise<void> {
  await attempt(async () => {
    const [loaded, html, list] = await Promise.all([
      getVersion(props.id),
      previewVersion(props.id),
      listShares(props.id),
    ])
    version.value = loaded
    preview.value = html
    shares.value = list
  })
}

/** Whether a section is shown. */
function isShown(id: CvSectionId): boolean {
  return !version.value?.layout.hidden.includes(id)
}

/** Shows or hides a section. */
function toggleSection(id: CvSectionId): void {
  if (!version.value) return
  const { layout } = version.value
  layout.hidden = isShown(id) ? [...layout.hidden, id] : layout.hidden.filter((s) => s !== id)
}

/** Moves a section in the order. */
function moveSection(index: number, delta: number): void {
  if (version.value) version.value.layout.order = moveItem(version.value.layout.order, index, delta)
}

/** Whether the limit of skills put forward is reached. */
const featuredFull = computed(
  () =>
    (version.value?.content.skills.filter((skill) => skill.featured).length ?? 0) >=
    MAX_FEATURED_SKILLS,
)

/** Shows or hides a skill; a hidden skill is no longer put forward. */
function toggleSkill(skill: CvSkill): void {
  skill.hidden = !skill.hidden
  if (skill.hidden) skill.featured = false
}

/** Moves an experience up (-1) or down (+1) in the version. */
function moveExperience(index: number, delta: number): void {
  if (!version.value) return
  const { content } = version.value
  content.experiences = moveItem(content.experiences, index, delta)
}

/** Saves the version, then refreshes the preview. */
async function save(): Promise<void> {
  if (!version.value) return
  const { name, status: versionStatus, content, layout } = version.value
  await attempt(async () => {
    version.value = await updateVersion(props.id, { name, status: versionStatus, content, layout })
    preview.value = await previewVersion(props.id)
  }, 'Version enregistrée.')
}

/** Downloads the PDF of the version. */
async function downloadPdf(): Promise<void> {
  await attempt(async () => {
    const url = URL.createObjectURL(await versionPdf(props.id))
    const link = document.createElement('a')
    link.href = url
    link.download = `${version.value?.name ?? 'cv'}.pdf`
    link.click()
    URL.revokeObjectURL(url)
  })
}

/** Duplicates the version and opens the copy. */
async function duplicate(): Promise<void> {
  await attempt(async () => {
    const copy = await duplicateVersion(props.id)
    await router.push({ name: RouteName.Version, params: { id: copy.id } })
    await load()
  })
}

/** Creates the personal links of the recipients. */
async function share(values: NewShare): Promise<void> {
  await attempt(async () => {
    issued.value = (await createShare(props.id, values)).recipients
    shares.value = await listShares(props.id)
    if (version.value) version.value.status = 'sent'
  })
}

/** Revokes a recipient or a whole share, then refreshes the list. */
async function revoke(kind: 'recipient' | 'share', id: string): Promise<void> {
  await attempt(async () => {
    await (kind === 'recipient' ? revokeRecipient(id) : revokeShare(id))
    shares.value = await listShares(props.id)
  }, 'Accès révoqué.')
}

onMounted(load)
</script>

<template>
  <section v-if="version" class="page version">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">
          <RouterLink :to="{ name: RouteName.Consultants }">Consultants</RouterLink>
          /
          <RouterLink
            :to="{ name: RouteName.ConsultantVersions, params: { id: version.consultant_id } }"
          >
            {{ version.content.first_name }} {{ version.content.last_name }}
          </RouterLink>
        </p>
        <h1>Versions de CV</h1>
        <p class="page-header__subtitle">{{ version.name }}</p>
      </div>
      <div class="actions">
        <button v-if="canEdit" class="btn" type="button" @click="duplicate">Dupliquer</button>
        <button class="btn" type="button" @click="downloadPdf">Exporter en PDF</button>
        <button
          v-if="canEdit"
          class="btn btn--primary"
          type="submit"
          form="version-form"
          :disabled="pending"
        >
          Enregistrer
        </button>
      </div>
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <p v-if="version.outdated" class="alert">
      <strong>Le CV maître a changé</strong> depuis cette version (elle reste figée).
    </p>

    <form id="version-form" class="editor" @submit.prevent="save">
      <fieldset class="card" :disabled="!canEdit">
        <legend>Version</legend>
        <div class="field">
          <label for="name">Nom de la version</label>
          <input id="name" v-model="version.name" type="text" required />
        </div>
        <div class="field">
          <label for="status">Statut</label>
          <select id="status" v-model="version.status">
            <option v-for="s in STATUSES" :key="s" :value="s">{{ STATUS_LABELS[s] }}</option>
          </select>
        </div>
      </fieldset>

      <fieldset class="card" :disabled="!canEdit">
        <legend>Contenu adapté</legend>
        <div class="field">
          <label for="job-title">Titre affiché</label>
          <input id="job-title" v-model="version.content.job_title" type="text" />
        </div>
        <div class="field">
          <label for="summary">Synthèse</label>
          <textarea id="summary" v-model="version.content.summary" rows="6" />
        </div>
        <p class="group-label">Expériences affichées</p>
        <div
          v-for="(experience, i) in version.content.experiences"
          :key="`e${i}`"
          class="check check--boxed experience"
        >
          <input
            :id="`exp-${i}`"
            type="checkbox"
            :checked="!experience.hidden"
            @change="experience.hidden = !experience.hidden"
          />
          <label :for="`exp-${i}`">{{ experience.title }} — {{ experience.company }}</label>
          <span v-if="experience.hidden" class="badge">Masquée</span>
          <button
            type="button"
            class="btn btn--small"
            :aria-label="`Monter l’expérience ${experience.title || i + 1}`"
            @click="moveExperience(i, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="btn btn--small"
            :aria-label="`Descendre l’expérience ${experience.title || i + 1}`"
            @click="moveExperience(i, 1)"
          >
            ↓
          </button>
        </div>
        <p id="skills-label" class="group-label">Compétences affichées</p>
        <p id="featured-hint" class="hint featured-hint">
          Les compétences mises en avant ({{ MAX_FEATURED_SKILLS }} au plus) sont nommées sous le
          titre du CV et passent en tête.
        </p>
        <ul class="skills" aria-labelledby="skills-label">
          <li v-for="(skill, i) in version.content.skills" :key="`s${i}`" class="skill">
            <input
              :id="`skill-${i}`"
              type="checkbox"
              :checked="!skill.hidden"
              @change="toggleSkill(skill)"
            />
            <label :for="`skill-${i}`" class="skill__name">{{ skill.name }}</label>
            <input
              :id="`skill-featured-${i}`"
              type="checkbox"
              :checked="skill.featured === true"
              :disabled="skill.hidden || (featuredFull && !skill.featured)"
              :aria-label="`Mettre en avant ${skill.name}`"
              aria-describedby="featured-hint"
              @change="skill.featured = !skill.featured"
            />
            <label :for="`skill-featured-${i}`" class="skill__featured">Mettre en avant</label>
          </li>
        </ul>
      </fieldset>

      <fieldset class="card" :disabled="!canEdit">
        <legend>Présentation</legend>
        <div class="check">
          <input id="anonymized" v-model="version.layout.anonymized" type="checkbox" />
          <label for="anonymized">Anonymiser (initiales, sans photo)</label>
        </div>
        <p class="group-label">Rubriques (ordre d'affichage)</p>
        <ol class="sections">
          <li
            v-for="(section, i) in version.layout.order"
            :key="section"
            class="check check--boxed"
          >
            <input
              :id="`section-${section}`"
              type="checkbox"
              :checked="isShown(section)"
              @change="toggleSection(section)"
            />
            <label :for="`section-${section}`">{{ SECTION_LABELS[section] }}</label>
            <span class="badge" :class="{ 'badge--success': isShown(section) }">
              {{ isShown(section) ? 'Affichée' : 'Masquée' }}
            </span>
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Monter ${SECTION_LABELS[section]}`"
              @click="moveSection(i, -1)"
            >
              ↑
            </button>
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Descendre ${SECTION_LABELS[section]}`"
              @click="moveSection(i, 1)"
            >
              ↓
            </button>
          </li>
        </ol>
      </fieldset>
    </form>

    <div class="preview">
      <p class="preview__label">Aperçu</p>
      <CvPreview :html="preview" title="Aperçu de la version" />
    </div>

    <SharePanel
      :shares="shares"
      :issued="issued"
      :can-edit="canEdit"
      @create="share"
      @revoke-recipient="revoke('recipient', $event)"
      @revoke-share="revoke('share', $event)"
    />
  </section>
  <section v-else class="page">
    <output v-if="status" class="message message--error">{{ status.text }}</output>
  </section>
</template>

<style scoped lang="scss">
// Editor on the left, preview on the right; header, notices and sharing take the full width.
.version {
  display: grid;
  grid-template-columns: minmax(18rem, 32rem) minmax(0, 1fr);
  gap: 0 1.5rem;
  align-items: start;

  > .page-header,
  > .alert,
  > .message,
  > :last-child {
    grid-column: 1 / -1;
  }

  @media (width <= 60rem) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.editor {
  grid-column: 1;
  min-width: 0;
}

.preview {
  grid-column: 2;
  min-width: 0;

  @media (width <= 60rem) {
    grid-column: 1;
  }

  &__label {
    margin: 0 0 0.5rem;
    color: var(--color-muted);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
}

.sections {
  margin: 0;
  padding: 0;
  list-style: none;
}

// Label stretched so the move buttons line up from one experience to the next.
.experience label {
  flex: 1;
}

.featured-hint {
  margin: -0.25rem 0 0.5rem;
}

// One row per skill: shown on the left, put forward on the right.
.skills {
  margin: 0;
  padding: 0;
  list-style: none;
}

.skill {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.625rem;
  min-height: 2.25rem;
  border-bottom: 1px solid var(--color-border-soft);

  &__name {
    flex: 1 1 8rem;
    font-weight: 600;
  }

  &__featured {
    color: var(--color-muted);
    font-size: 0.875rem;
  }
}
</style>
