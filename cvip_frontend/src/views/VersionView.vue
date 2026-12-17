<script setup lang="ts">
/** Commercial version editor: title, summary and AI expertise rewritten, sections and entries shown or hidden, order, skill categories put forward, anonymization, resynchronization with the master CV, preview and sharing; a sent or archived version is read-only except its name and status, the version of a deactivated consultant is read-only altogether. */
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  EXPERIENCE_KIND_LABELS,
  STATUS_LABELS,
  createShare,
  duplicateVersion,
  getVersion,
  getVersionDiff,
  listShares,
  previewVersion,
  previewVersionDraft,
  resyncVersion,
  revokeRecipient,
  revokeShare,
  updateVersion,
  versionPdf,
} from '@/api/cv/cv.api'
import type {
  CvExperience,
  CvSkill,
  CvVersion,
  DiffEntry,
  DiffSection,
  DiffSectionId,
  IssuedLink,
  NewShare,
  Share,
  VersionStatus,
} from '@/api/cv/cv.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvPreview from '@/components/CvPreview.vue'
import CvPreviewButton from '@/components/CvPreviewButton.vue'
import SectionOrder from '@/components/SectionOrder.vue'
import SharePanel from '@/components/SharePanel.vue'
import DiffGapLine from '@/components/DiffGapLine.vue'
import MasterTextGap from '@/components/MasterTextGap.vue'
import VersionDiffEntry from '@/components/VersionDiffEntry.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { RouteName } from '@/router/route-name'
import { moveItem, toggleItem } from '@/services/list'
import { shareState } from '@/services/share-state'
import { MAX_FEATURED_CATEGORIES, MAX_FEATURED_SKILLS } from '@/services/skills'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ id: string }>()
const router = useRouter()
const session = useSessionStore()
const canEdit = computed(() => session.can('writeVersions'))
const { status, pending, attempt } = useActionStatus()

const version = ref<CvVersion | null>(null)
// Kept apart from the version: only its reading says it, the responses of the writes replace it without.
const consultantInactive = ref(false)
/** Whether the version takes changes from this user: they write versions and its consultant is still active. */
const canWrite = computed(() => canEdit.value && !consultantInactive.value)
const preview = ref<string | null>(null)
const shares = ref<Share[]>([])
const issued = ref<IssuedLink[]>([])
const diff = ref<DiffSection[]>([])
// Whether the differences with the master CV are drawn in the editor.
const diffShown = ref(false)
const resyncAsked = ref(false)
const resyncTexts = ref(false)

const STATUSES = Object.keys(STATUS_LABELS) as VersionStatus[]

/** Whether `diff` holds the differences of the version as it is now. */
let diffFresh = false

/** Forgets the differences: the version changed, they are read again when next shown. */
function invalidateDiff(): void {
  diff.value = []
  diffFresh = false
}

/** Reads the differences with the master CV, only when they are shown, out of date and the version is outdated. */
async function loadDiff(): Promise<void> {
  if (!diffShown.value || diffFresh || !version.value?.outdated) return
  try {
    diff.value = await getVersionDiff(props.id)
    diffFresh = true
  } catch {
    // The notice already says the master CV changed; the detail is a help, so its failure leaves the page usable.
  }
}

/** Shows or hides the differences, reading them the first time they are shown. */
async function toggleDiff(): Promise<void> {
  diffShown.value = !diffShown.value
  await loadDiff()
}

/** Rewritten texts, which a report takes from the master CV only when asked to. */
const TEXT_SECTIONS = ['jobTitle', 'summary', 'aiExpertise'] as const

/** Sections whose differences are drawn beside the fields of the editor. */
const INLINE_SECTIONS: ReadonlySet<DiffSectionId> = new Set([
  ...TEXT_SECTIONS,
  'experiences',
  'skills',
])

/** Entries of each section of the differences, none while they are hidden. */
const entriesBySection = computed(
  () => new Map(diffShown.value ? diff.value.map((s) => [s.section, s.entries]) : []),
)

/** Entries of a section of the differences. */
const entriesOf = (section: DiffSectionId): DiffEntry[] => entriesBySection.value.get(section) ?? []

/** Matching key of an item of the version: case and surrounding spaces ignored. */
const gapKey = (section: DiffSectionId, name: string): string =>
  `${section}|${name.trim().toLowerCase()}`

/** Gaps of the items the version holds (changed or dropped from the master CV), by section and name. */
const gapsByName = computed(() => {
  const gaps = new Map<string, DiffEntry>()
  for (const [section, entries] of entriesBySection.value)
    for (const entry of entries)
      if (entry.kind !== 'added' && entry.name !== undefined)
        gaps.set(gapKey(section, entry.name), entry)
  return gaps
})

/** Value the master CV holds for a rewritten text, when it differs from the version's. */
const masterText = (
  section: DiffSectionId,
): { before: string | null; after: string | null } | null =>
  entriesOf(section)[0]?.changes?.[0] ?? null

/** First rewritten text whose master value differs: the only one to carry the note about the texts option. */
const firstTextGap = computed(() => TEXT_SECTIONS.find((section) => masterText(section)))

/** Classes of the frame around a rewritten text the master CV changed. */
const textFrame = (section: DiffSectionId): string[] =>
  masterText(section) ? ['gap-box', 'gap-box--modified'] : []

/** Entries the master CV has that the version lacks. */
const added = (section: DiffSectionId): DiffEntry[] =>
  entriesOf(section).filter((entry) => entry.kind === 'added')

/** Gap of an item of the version, found by its name: dropped from the master CV, or changed there. */
const gapOf = (section: DiffSectionId, name: string): DiffEntry | undefined =>
  gapsByName.value.get(gapKey(section, name))

/** Classes of the box that tints an item by how the master CV differs for it, none when it does not. */
const gapClass = (entry: DiffEntry | undefined): string[] =>
  entry ? ['gap-box', `gap-box--${entry.kind}`] : []

/** Gap of a skill of the version, found by its name. */
const skillGap = (skill: CvSkill): DiffEntry | undefined => gapOf('skills', skill.name)

/** Gap of an experience of the version, named as the differences name it. */
const experienceGap = (experience: CvExperience): DiffEntry | undefined =>
  gapOf('experiences', `${experience.company} (${experience.start_date})`)

/** Sections the editor does not show: their differences are listed apart. */
const otherGaps = computed(() =>
  diffShown.value ? diff.value.filter((s) => !INLINE_SECTIONS.has(s.section)) : [],
)

/** Loads the version, its preview and its shares, together. */
async function load(): Promise<void> {
  await attempt(async () => {
    const [loaded, html, list] = await Promise.all([
      getVersion(props.id),
      previewVersion(props.id),
      listShares(props.id),
    ])
    version.value = loaded
    invalidateDiff()
    await loadDiff()
    consultantInactive.value = loaded.consultant_active === false
    savedStatus.value = loaded.status
    preview.value = html
    shares.value = list
  })
}

/** Whether the limit of skills put forward is reached. */
const featuredFull = computed(
  () =>
    (version.value?.content.skills.filter((skill) => skill.featured).length ?? 0) >=
    MAX_FEATURED_SKILLS,
)

/** Shows or hides a skill; a hidden skill is no longer put forward, nor its category once it has no skill shown. */
function toggleSkill(skill: CvSkill): void {
  skill.hidden = !skill.hidden
  if (!skill.hidden || !version.value) return
  skill.featured = false
  const { layout } = version.value
  layout.featured_categories = layout.featured_categories.filter((category) =>
    categories.value.includes(category),
  )
}

/** Categories of the skills shown, in the order of the CV: the tiles the commercial may choose from. */
const categories = computed(() => [
  ...new Set(
    (version.value?.content.skills ?? [])
      .filter((skill) => !skill.hidden && skill.category)
      .map((skill) => skill.category as string),
  ),
])

/** Puts a skill category forward as a tile, or takes it back. */
function toggleCategory(category: string): void {
  if (!version.value) return
  const { layout } = version.value
  layout.featured_categories = toggleItem(layout.featured_categories, category)
}

/** Whether the limit of categories put forward is reached; a category no longer shown does not count. */
const categoriesFull = computed(
  () =>
    (version.value?.layout.featured_categories.filter((category) =>
      categories.value.includes(category),
    ).length ?? 0) >= MAX_FEATURED_CATEGORIES,
)

/** Moves an experience up (-1) or down (+1) in the version. */
function moveExperience(index: number, delta: number): void {
  if (!version.value) return
  const { content } = version.value
  content.experiences = moveItem(content.experiences, index, delta)
}

/** Whether the preview beside the editor shows changes not saved yet. */
const previewIsDraft = ref(false)

/** Rendering of the version with the changes being typed, or of the saved one when it takes none; `null` on failure. */
async function draftPreview(): Promise<string | null> {
  if (!version.value) return null
  if (!canWrite.value || locked.value) return preview.value
  const { content, layout } = version.value
  let html: string | null = null
  await attempt(async () => {
    html = await previewVersionDraft(props.id, { content, layout })
  })
  return html
}

/** Refreshes the preview beside the editor with the changes being typed. */
async function refreshPreview(): Promise<void> {
  const html = await draftPreview()
  if (html === null) return
  preview.value = html
  previewIsDraft.value = canWrite.value && !locked.value
}

/** Status as saved, not as being edited: a sent or archived version keeps what the client received. */
const savedStatus = ref<VersionStatus | null>(null)
/** Whether the version was sent or archived: a duplicate takes the changes instead. */
const locked = computed(() => savedStatus.value === 'sent' || savedStatus.value === 'archived')
/** Whether the version was archived: its links are cut and it is no longer shared. */
const archived = computed(() => savedStatus.value === 'archived')
/** Statuses the select offers: a sent version only goes on to archived, an archived one stays so. */
const statusOptions = computed<VersionStatus[]>(() => {
  if (savedStatus.value === 'archived') return ['archived']
  return savedStatus.value === 'sent' ? ['sent', 'archived'] : STATUSES
})

const archiveAsked = ref(false)
/** Whether saving now moves the version to archived, which asks for a confirmation first. */
const archiving = computed(
  () => version.value?.status === 'archived' && savedStatus.value !== 'archived',
)
/** Personal links still usable, the ones archiving cuts. */
const activeLinks = computed(() => {
  const now = new Date()
  return shares.value
    .filter((share) => shareState(share, now) === 'active')
    .flatMap((share) => share.recipients)
    .filter((recipient) => !recipient.revoked_at).length
})

/** Saves the version, then refreshes the preview; a locked version only sends its name and status. */
async function save(): Promise<void> {
  if (!version.value) return
  const { name, status: versionStatus, content, layout } = version.value
  const values = locked.value
    ? { name, status: versionStatus }
    : { name, status: versionStatus, content, layout }
  const archiveNow = archiving.value
  await attempt(
    async () => {
      const { outdated } = version.value ?? {}
      version.value = { ...(await updateVersion(props.id, values)), outdated }
      savedStatus.value = version.value.status
      invalidateDiff()
      const [, html] = await Promise.all([loadDiff(), previewVersion(props.id)])
      preview.value = html
      previewIsDraft.value = false
      // Archiving revoked the links in the same operation.
      if (archiveNow) shares.value = await listShares(props.id)
    },
    archiveNow ? 'Version archivée : ses liens sont coupés.' : 'Version enregistrée.',
  )
}

/** Saves the version, after a confirmation when it is being archived. */
async function submit(): Promise<void> {
  if (archiving.value) archiveAsked.value = true
  else await save()
}

/** Closes the archiving confirmation, the focus back on the save button. */
async function closeArchive(): Promise<void> {
  archiveAsked.value = false
  await nextTick()
  document.getElementById('version-save')?.focus()
}

/** Gives up archiving: the status goes back to the saved one. */
async function cancelArchive(): Promise<void> {
  if (version.value && savedStatus.value) version.value.status = savedStatus.value
  await closeArchive()
}

/** Archives the version once confirmed. */
async function confirmArchive(): Promise<void> {
  await closeArchive()
  await save()
}

/** Closes the confirmation, the focus back on the button that opened it. */
async function closeResync(): Promise<void> {
  resyncAsked.value = false
  // Once closed: closing gives the focus back to what had it before, the page itself in WebKit, which does
  // not focus a clicked button.
  await nextTick()
  document.getElementById('resync-open')?.focus()
}

/** Asks to confirm a resynchronization, its texts option unchecked. */
function askResync(): void {
  resyncTexts.value = false
  resyncAsked.value = true
}

/** Brings the version up to date with the master CV, then names the tiles it lost. */
async function resync(): Promise<void> {
  await closeResync()
  let removed: string[] = []
  const done = await attempt(async () => {
    const { removed_featured_categories: lost, ...resynced } = await resyncVersion(props.id, {
      include_texts: resyncTexts.value,
    })
    removed = lost
    version.value = resynced
    savedStatus.value = resynced.status
    invalidateDiff()
    const [, html] = await Promise.all([loadDiff(), previewVersion(props.id)])
    preview.value = html
    previewIsDraft.value = false
  })
  if (!done) return
  const label = removed.length > 1 ? 'Catégories retirées' : 'Catégorie retirée'
  const tiles = removed.length ? ` ${label} des tuiles : ${removed.join(', ')}.` : ''
  status.value = { kind: 'success', text: `Version resynchronisée avec le CV maître.${tiles}` }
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
    savedStatus.value = 'sent'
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
        <button v-if="canWrite" class="btn" type="button" @click="duplicate">Dupliquer</button>
        <CvPreviewButton
          label="Prévisualiser en HTML"
          title="Aperçu de la version en grand"
          :load="draftPreview"
        />
        <button class="btn" type="button" @click="downloadPdf">Exporter en PDF</button>
        <button
          v-if="canWrite"
          id="version-save"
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
    <p v-if="consultantInactive" class="alert">
      <strong>Consultant désactivé</strong> : cette version reste lisible, mais elle ne se modifie,
      ne se duplique ni ne se partage plus, et ses liens sont coupés.
      <template v-if="canEdit"
        >Les RH ou un administrateur peuvent rouvrir ces actions par la réactivation de son compte ;
        les liens coupés le restent.</template
      >
    </p>
    <div v-if="version.outdated && !consultantInactive" class="alert alert--actions">
      <p class="alert__text">
        <strong>Le CV maître a changé</strong> depuis cette version (elle reste figée).
        <template v-if="canEdit && locked"
          >Elle est figée : dupliquez-la pour envoyer une version à jour, le client garde celle
          qu’il a reçue.</template
        >
        <template v-else-if="canEdit"
          >« Reporter dans cette version » reprend ses changements en gardant vos choix.</template
        >
      </p>
      <div class="alert__actions">
        <button id="diff-toggle" class="btn" type="button" @click="toggleDiff">
          {{ diffShown ? 'Masquer les écarts' : 'Afficher les écarts' }}
        </button>
        <button
          v-if="canWrite && !locked"
          id="resync-open"
          class="btn btn--warning"
          type="button"
          :disabled="pending"
          @click="askResync"
        >
          Reporter dans cette version
        </button>
      </div>
    </div>
    <p v-if="locked && !consultantInactive" class="alert locked-notice">
      <template v-if="archived">
        <strong>Version archivée</strong> : ses liens sont coupés et elle ne se partage plus. Seul
        son nom se modifie.
        <template v-if="canEdit"
          >Pour l’envoyer de nouveau avec des corrections, dupliquez-la.</template
        >
      </template>
      <template v-else>
        <strong>Version envoyée</strong> : le client garde ce qu’il a reçu, son contenu, sa mise en
        page et son anonymisation ne se modifient plus.
        <template v-if="canEdit"
          >Vous pouvez la renommer, l’archiver ou la partager à d’autres destinataires ; pour la
          corriger, dupliquez-la.</template
        >
      </template>
    </p>
    <ConfirmDialog
      :open="resyncAsked"
      title="Reporter les écarts dans cette version ?"
      confirm-label="Reporter dans cette version"
      cancel-label="Annuler"
      @confirm="resync"
      @cancel="closeResync"
    >
      <p class="resync-text">
        La version reprend le CV maître actuel : identité, compétences et leurs catégories,
        expériences, formations, certifications, langues, secteurs et centres d’intérêt.
      </p>
      <p class="resync-text">
        Elle garde vos choix : titre, synthèse et expertise IA réécrits, rubriques, expériences
        masquées et leur ordre, compétences mises en avant, catégories encore portées par une
        compétence affichée, anonymisation.
      </p>
      <p class="check resync-option resync-text">
        <input id="resync-texts" v-model="resyncTexts" type="checkbox" />
        <label for="resync-texts"
          >Reprendre aussi le titre, la synthèse et l’expertise IA du CV maître</label
        >
      </p>
      <p class="resync-text">Les modifications non enregistrées de cette page seront perdues.</p>
    </ConfirmDialog>
    <ConfirmDialog
      id="archive-dialog"
      :open="archiveAsked"
      title="Archiver cette version ?"
      confirm-label="Archiver"
      cancel-label="Annuler"
      @confirm="confirmArchive"
      @cancel="cancelArchive"
    >
      <p class="resync-text">
        Une version archivée ne se modifie plus, sauf son nom, et ne se partage plus. Pour la
        corriger, il faudra la dupliquer.
      </p>
      <p v-if="activeLinks" class="resync-text">
        <strong>
          {{
            activeLinks === 1
              ? '1 lien actif sera coupé'
              : `${activeLinks} liens actifs seront coupés`
          }}
        </strong>
        : leurs destinataires verront « Ce CV n’est plus disponible ».
      </p>
      <p v-else class="resync-text">Aucun lien actif à couper.</p>
    </ConfirmDialog>

    <form id="version-form" class="editor" @submit.prevent="submit">
      <fieldset class="card" :disabled="!canWrite">
        <legend>Version</legend>
        <div class="field">
          <label for="name">Nom de la version</label>
          <input id="name" v-model="version.name" type="text" required />
        </div>
        <div class="field">
          <label for="status">Statut</label>
          <select
            id="status"
            v-model="version.status"
            :disabled="archived"
            aria-describedby="status-hint"
          >
            <option v-for="s in statusOptions" :key="s" :value="s">{{ STATUS_LABELS[s] }}</option>
          </select>
          <p v-if="!archived && !consultantInactive" id="status-hint" class="hint">
            « Envoyée » et « Archivée » sont définitives : la version ne se modifie plus et ne
            revient pas en brouillon ; pour la corriger, on la duplique. « Archivée » coupe aussi
            ses liens.
          </p>
        </div>
      </fieldset>

      <fieldset class="card" :disabled="!canWrite || locked">
        <legend>Contenu adapté</legend>
        <div :class="textFrame('jobTitle')">
          <div class="field">
            <label for="job-title">Titre affiché</label>
            <input id="job-title" v-model="version.content.job_title" type="text" />
          </div>
          <MasterTextGap
            v-if="masterText('jobTitle')"
            v-bind="masterText('jobTitle')!"
            :note="firstTextGap === 'jobTitle'"
          />
        </div>
        <div :class="textFrame('summary')">
          <div class="field">
            <label for="summary">Synthèse</label>
            <textarea id="summary" v-model="version.content.summary" rows="6" />
          </div>
          <MasterTextGap
            v-if="masterText('summary')"
            v-bind="masterText('summary')!"
            :note="firstTextGap === 'summary'"
          />
        </div>
        <div :class="textFrame('aiExpertise')">
          <div class="field">
            <label for="ai-expertise">Expertise IA</label>
            <textarea id="ai-expertise" v-model="version.content.ai_expertise" rows="4" />
          </div>
          <MasterTextGap
            v-if="masterText('aiExpertise')"
            v-bind="masterText('aiExpertise')!"
            :note="firstTextGap === 'aiExpertise'"
          />
        </div>
        <p class="group-label">Expériences affichées</p>
        <div
          v-for="(experience, i) in version.content.experiences"
          :key="`e${i}`"
          :class="['check check--boxed experience', gapClass(experienceGap(experience))]"
        >
          <input
            :id="`exp-${i}`"
            type="checkbox"
            :checked="!experience.hidden"
            @change="experience.hidden = !experience.hidden"
          />
          <label :for="`exp-${i}`"
            >{{ experience.title }} — {{ experience.company }}
            <span v-if="experience.kind === 'previous'" class="experience__kind"
              >({{ EXPERIENCE_KIND_LABELS.previous }})</span
            >
          </label>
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
          <DiffGapLine v-if="experienceGap(experience)" :entry="experienceGap(experience)!" />
        </div>
        <ul class="ghosts">
          <li v-for="entry in added('experiences')" :key="entry.name">
            <VersionDiffEntry section="experiences" :entry="entry" />
          </li>
        </ul>
        <p id="skills-label" class="group-label">Compétences affichées</p>
        <p id="featured-hint" class="hint featured-hint">
          Les compétences mises en avant ({{ MAX_FEATURED_SKILLS }} au plus) sont nommées sous le
          titre du CV et passent en tête.
        </p>
        <ul class="skills" aria-labelledby="skills-label">
          <li
            v-for="(skill, i) in version.content.skills"
            :key="`s${i}`"
            :class="['skill', gapClass(skillGap(skill))]"
          >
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
            <DiffGapLine v-if="skillGap(skill)" :entry="skillGap(skill)!" />
          </li>
          <li v-for="entry in added('skills')" :key="entry.name">
            <VersionDiffEntry section="skills" :entry="entry" />
          </li>
        </ul>
      </fieldset>

      <fieldset class="card" :disabled="!canWrite || locked">
        <legend>Présentation</legend>
        <div class="check">
          <input id="anonymized" v-model="version.layout.anonymized" type="checkbox" />
          <label for="anonymized">Anonymiser (initiales, sans photo)</label>
        </div>
        <p id="categories-label" class="group-label">Catégories mises en avant</p>
        <p v-if="categories.length" id="categories-hint" class="hint">
          Choisissez les catégories de compétences ({{ MAX_FEATURED_CATEGORIES }} au plus) qui
          répondent à l'appel d'offres : elles apparaissent en tuiles sous le profil, après
          l'expérience globale.
        </p>
        <p v-else id="categories-empty" class="hint">
          Aucune compétence affichée n'a de catégorie. Les catégories viennent du référentiel de
          compétences, tenu par les RH ; elles sont copiées dans la version à sa création et à
          chaque resynchronisation avec le CV maître.
        </p>
        <ul v-if="categories.length" class="categories" aria-labelledby="categories-label">
          <li v-for="(category, i) in categories" :key="category" class="check">
            <input
              :id="`category-${i}`"
              type="checkbox"
              :checked="version.layout.featured_categories.includes(category)"
              :disabled="categoriesFull && !version.layout.featured_categories.includes(category)"
              aria-describedby="categories-hint"
              @change="toggleCategory(category)"
            />
            <label :for="`category-${i}`">{{ category }}</label>
          </li>
        </ul>
        <p class="group-label">Rubriques (ordre d'affichage)</p>
        <SectionOrder
          v-model:order="version.layout.order"
          v-model:hidden="version.layout.hidden"
          :gaps="otherGaps"
        />
      </fieldset>
    </form>

    <div class="preview">
      <div class="preview__head">
        <p class="preview__label">Aperçu</p>
        <button
          v-if="canWrite && !locked"
          class="btn btn--small"
          type="button"
          :disabled="pending"
          @click="refreshPreview"
        >
          Actualiser l’aperçu
        </button>
      </div>
      <output v-if="previewIsDraft" class="preview__note">
        Aperçu non enregistré : il montre vos modifications en cours, qui ne sont enregistrées
        qu’après « Enregistrer ».
      </output>
      <CvPreview :html="preview" title="Aperçu de la version" />
    </div>

    <SharePanel
      :shares="shares"
      :issued="issued"
      :can-edit="canEdit"
      :archived="archived"
      :consultant-inactive="consultantInactive"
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

// Notice and its buttons: the text first, the buttons beside it or under it on a narrow screen.
.alert--actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
  justify-content: space-between;
}

.alert__text {
  flex: 1 1 20rem;
  margin: 0;
}

.alert__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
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

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin: 0 0 0.5rem;
  }

  &__note {
    display: block;
    margin: 0 0 0.5rem;
    font-size: 0.875rem;
  }

  &__label {
    margin: 0;
    color: var(--color-muted);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
}

.categories {
  margin: 0 0 1rem;
  padding: 0;
  list-style: none;
}

// Paragraphs of the confirmation: their spacing belongs here, the dialog only frames them.
.resync-text {
  margin: 0 0 0.75rem;
}

// A long option label stays beside its box instead of wrapping under it.
.resync-option label {
  flex: 1 1 0;
  min-width: 0;
}

// Label stretched so the move buttons line up from one experience to the next.
.experience label {
  flex: 1;
}

.ghosts {
  margin: 0;
  padding: 0;
  list-style: none;
}

// Item the master CV no longer has: struck through, and named so by its tag.
.experience.gap-box--removed label,
.skill.gap-box--removed .skill__name {
  text-decoration: line-through;
}

// A skill keeps its separator as a dashed line when it is boxed.
.skill.gap-box {
  border-bottom: 1px dashed var(--gap-line);
}

.experience__kind {
  color: var(--color-muted);
  font-size: 0.875rem;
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
