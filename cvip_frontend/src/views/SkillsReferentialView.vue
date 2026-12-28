<script setup lang="ts">
/** Skills tab of the referentials: search and filters, creation and changes in a window, category of several at once, merge and deactivation. */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { Tags } from '@lucide/vue'
import { listSkillCategories } from '@/api/referentials/skill-categories.api'
import type { SkillCategory } from '@/api/referentials/skill-categories.api'
import { SKILL_KIND_LABELS, setSkillCategory, skillsAdmin } from '@/api/referentials/skills.api'
import type { Skill, SkillKind, SkillValues } from '@/api/referentials/skills.api'
import DisableDialog from '@/components/DisableDialog.vue'
import MergeDialog from '@/components/MergeDialog.vue'
import ReferentialFormDialog from '@/components/ReferentialFormDialog.vue'
import ReferentialPage from '@/components/ReferentialPage.vue'
import ReferentialTable from '@/components/ReferentialTable.vue'
import SkillsToCheck from '@/components/SkillsToCheck.vue'
import { useAsked } from '@/composables/useAsked'
import { useDialogForm } from '@/composables/useDialogForm'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { useToast } from '@/composables/useToast'
import { useSkillReviewsStore } from '@/stores/skill-reviews'
import type { ReferentialRow } from '@/services/referential-admin'
import { countOf, foldText } from '@/services/text'

const {
  items,
  loaded,
  status,
  refusal,
  pending,
  canonical,
  synonyms,
  editing,
  merging,
  disabling,
  mergeTargets,
  write,
  edit,
  save,
  toggle,
  disable,
  startMerge,
  merge,
} = useReferentialAdmin(skillsAdmin, { nameOf: (skill: Skill) => skill.name })
const toast = useToast()
const reviews = useSkillReviewsStore()
// Read again after each write: a check or a merge takes a skill out of the list, and out of the count of the menu.
watch(items, () => {
  reviews.load().catch(() => {
    status.value = { kind: 'error', text: 'La liste des compétences à vérifier ne répond pas.' }
  })
})

/** Skills to check that are listed, with who created each. */
const toCheck = computed(() =>
  reviews.items.filter(({ id }) => canonical.value.some((skill) => skill.id === id)),
)
/** Who created the skill of the window, when it waits for a check. */
const author = computed(() =>
  editing.value?.item?.needs_review
    ? (toCheck.value.find(({ id }) => id === editing.value?.item?.id)?.author_name ?? null)
    : null,
)

/** Categories offered; without them, the choice of a category stays empty. */
const categories = shallowRef<SkillCategory[]>([])
onMounted(async () => {
  try {
    categories.value = await listSkillCategories()
  } catch {
    status.value = { kind: 'error', text: 'Les catégories ne répondent pas.' }
  }
})

const filter = ref('')
useAsked(
  (what, target) => {
    if (what === 'nouveau') edit(null)
    else if (what === 'classer') filter.value = 'none'
    else if (target && items.value.some(({ id }) => id === target)) {
      if (what === 'verifier') edit(target)
      else if (what === 'fusionner') startMerge(target)
    }
  },
  () => loaded.value,
)
/** Skills ticked to change their category together. */
const selected = ref<string[]>([])
/** Whether the window that changes the category of the ticked skills is open. */
const assigning = ref(false)

const rows = computed<ReferentialRow[]>(() =>
  canonical.value.map((skill) => ({
    id: skill.id,
    name: skill.name,
    synonyms: synonyms.value.get(skill.id) ?? [],
    cells: [
      { text: skill.category ?? 'Sans catégorie', missing: !skill.category },
      { text: SKILL_KIND_LABELS[skill.kind] },
    ],
    consultants: skill.consultant_count,
    active: skill.active,
    flags: [
      ...(skill.active ? [] : ['off']),
      ...(skill.active && !skill.category ? ['none'] : []),
      ...(skill.active && skill.needs_review ? ['review'] : []),
    ],
  })),
)
// What is no longer listed is no longer ticked.
watch(rows, (now) => {
  selected.value = selected.value.filter((id) => now.some((row) => row.id === id))
})

const form = useDialogForm(
  () => editing.value !== null,
  () => {
    const skill = editing.value?.item
    return {
      name: skill?.name ?? '',
      kind: (skill?.kind ?? 'technical') as SkillKind,
      category_id: skill?.category_id ?? '',
    }
  },
)

/** Skill already holding a name close to the one typed. */
const twin = computed(() => {
  const typed = foldText(form.name.trim())
  if (typed.length < 3) return undefined
  return canonical.value.find(
    (skill) => skill.id !== editing.value?.item?.id && foldText(skill.name).includes(typed),
  )
})

/** Sends the values of the window. */
function submit(): void {
  const values: SkillValues = {
    name: form.name.trim(),
    kind: form.kind,
    category_id: form.category_id || null,
    // Saving a skill that waits for a check validates it.
    ...(editing.value?.item?.needs_review && { needs_review: false }),
  }
  save(values)
}

/** Category given to the ticked skills. */
const assignment = useDialogForm(
  () => assigning.value,
  () => ({ category_id: categories.value[0]?.id ?? '' }),
)

/** Gives the chosen category to the ticked skills, with « Annuler » back to what each had. */
async function assign(): Promise<void> {
  const ids = [...selected.value]
  const before = canonical.value.filter((skill) => ids.includes(skill.id))
  const done = await write(() => setSkillCategory(ids, assignment.category_id || null))
  if (!done) return
  assigning.value = false
  selected.value = []
  filter.value = ''
  toast.show('Catégorie changée', () =>
    write(async () => {
      for (const id of new Set(before.map((skill) => skill.category_id))) {
        const same = before.filter((skill) => skill.category_id === id).map((skill) => skill.id)
        await setSkillCategory(same, id)
      }
    }),
  )
}

/** Names of the ticked skills. */
const selectedNames = computed(() =>
  canonical.value
    .filter((skill) => selected.value.includes(skill.id))
    .map((skill) => skill.name)
    .join(', '),
)
</script>

<template>
  <ReferentialPage new-label="Nouvelle compétence" @create="edit(null)">
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <SkillsToCheck :skills="toCheck" @check="edit" @merge="startMerge" />

    <ReferentialTable
      v-model:filter="filter"
      v-model:selected="selected"
      caption="Liste des compétences"
      :columns="['Catégorie', 'Type']"
      :rows="rows"
      :filters="[
        { value: 'review', label: 'À vérifier' },
        { value: 'none', label: 'Sans catégorie' },
      ]"
      feminine
      @edit="edit"
      @merge="startMerge"
      @toggle="toggle"
    >
      <template #state="{ row }">
        <span v-if="row.flags.includes('review')" class="badge badge--warning">À vérifier</span>
        <span v-else class="badge" :class="{ 'badge--success': row.active }">
          {{ row.active ? 'Active' : 'Désactivée' }}
        </span>
      </template>
      <template #selection>
        <div v-if="selected.length > 0" class="alert actions selection">
          <b>{{ countOf(selected.length, 'sélectionnée', 'sélectionnées') }}</b>
          <button type="button" class="btn selection__first" @click="assigning = true">
            <Tags aria-hidden="true" :size="16" />Changer de catégorie
          </button>
          <button type="button" class="btn btn--quiet" @click="selected = []">
            Tout désélectionner
          </button>
        </div>
      </template>
    </ReferentialTable>

    <ReferentialFormDialog
      :open="editing !== null"
      :title="editing?.item ? 'Modifier la compétence' : 'Nouvelle compétence'"
      :pending="pending"
      :error="refusal"
      @save="submit"
      @close="editing = null"
    >
      <p v-if="editing?.item?.needs_review" class="alert">
        <b v-if="author">Créée par {{ author }}</b
        ><b v-else>Créée par un consultant</b>, déjà sur son CV. Corrigez le nom ou la catégorie si
        besoin, puis enregistrez pour la valider.
      </p>
      <div class="field">
        <label for="skill-name">Nom</label>
        <input
          id="skill-name"
          v-model="form.name"
          type="text"
          required
          maxlength="200"
          autocomplete="off"
        />
      </div>
      <p v-if="twin" class="alert">
        « {{ twin.name }} » existe déjà :
        {{ countOf(twin.consultant_count, 'consultant l’utilise', 'consultants l’utilisent') }}.
      </p>
      <div class="field">
        <label for="skill-category">Catégorie</label>
        <select id="skill-category" v-model="form.category_id">
          <option value="">Sans catégorie</option>
          <option v-for="category in categories" :key="category.id" :value="category.id">
            {{ category.name }}
          </option>
        </select>
      </div>
      <div class="field">
        <label for="skill-kind">Type</label>
        <select id="skill-kind" v-model="form.kind">
          <option v-for="(label, kind) in SKILL_KIND_LABELS" :key="kind" :value="kind">
            {{ label }}
          </option>
        </select>
      </div>
      <p v-if="editing?.item && synonyms.get(editing.item.id)" class="hint">
        Trouvée aussi avec : {{ synonyms.get(editing.item.id)!.join(', ') }}
      </p>
      <p v-if="editing?.item && editing.item.consultant_count > 0" class="hint">
        Le nouveau nom apparaît sur les CV maîtres. Les versions déjà partagées ne changent pas.
      </p>
    </ReferentialFormDialog>

    <ReferentialFormDialog
      :open="assigning"
      title="Changer de catégorie"
      :pending="pending"
      :error="refusal"
      @save="assign"
      @close="assigning = false"
    >
      <p>{{ selectedNames }}</p>
      <div class="field">
        <label for="assigned-category">Nouvelle catégorie</label>
        <select id="assigned-category" v-model="assignment.category_id">
          <option value="">Sans catégorie</option>
          <option v-for="category in categories" :key="category.id" :value="category.id">
            {{ category.name }}
          </option>
        </select>
      </div>
    </ReferentialFormDialog>

    <MergeDialog
      :open="merging !== null"
      title="Fusionner la compétence"
      :source-name="merging?.name ?? ''"
      :targets="mergeTargets"
      :pending="pending"
      :error="refusal"
      @merge="merge"
      @close="merging = null"
    >
      <template #default="{ target }">
        <template v-if="merging?.consultant_count === 0">Aucun CV ne l’utilise encore.</template>
        <template v-else-if="merging?.consultant_count === 1">
          Le CV d’un consultant passe à « {{ target }} ».
        </template>
        <template v-else>
          Les CV de {{ merging?.consultant_count }} consultants passent à « {{ target }} ».
        </template>
        Chercher « {{ merging?.name }} » la trouvera toujours.
      </template>
    </MergeDialog>

    <DisableDialog
      :name="disabling?.name ?? null"
      :pending="pending"
      :error="refusal"
      @confirm="disable"
      @cancel="disabling = null"
    />
  </ReferentialPage>
</template>

<style scoped lang="scss">
.selection {
  background: var(--color-primary-soft);
  color: var(--color-primary-ink);

  // `.alert` is a block: restated here so that the line holds.
  display: flex;

  // The buttons sit at the end of the line, after the count.
  &__first {
    margin-left: auto;
  }
}
</style>
