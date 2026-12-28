<script setup lang="ts">
/** Categories tab of the referentials: the list that groups the skills, its order, renaming, merge and removal of an empty one. */
import { computed, shallowRef } from 'vue'
import { Merge, Pencil, Trash2, Undo2 } from '@lucide/vue'
import {
  createSkillCategory,
  listSkillCategories,
  mergeSkillCategory,
  orderSkillCategories,
  removeSkillCategory,
  updateSkillCategory,
} from '@/api/referentials/skill-categories.api'
import type { SkillCategory } from '@/api/referentials/skill-categories.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import MergeDialog from '@/components/MergeDialog.vue'
import ReferentialFormDialog from '@/components/ReferentialFormDialog.vue'
import ReferentialPage from '@/components/ReferentialPage.vue'
import SortableList from '@/components/SortableList.vue'
import SortGrip from '@/components/SortGrip.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { useReferentialList } from '@/composables/useReferentialAdmin'
import { moveItem } from '@/services/list'
import { countOf } from '@/services/text'
import { blankToNull } from '@/utils/form-value'

const {
  status,
  refusal,
  pending,
  items: categories,
  editing,
  merging,
  write,
  clear,
  edit,
  save,
  startMerge,
  merge,
} = useReferentialList({
  list: listSkillCategories,
  create: createSkillCategory,
  update: updateSkillCategory,
  merge: mergeSkillCategory,
})
const removing = shallowRef<SkillCategory | null>(null)

const form = useDialogForm(
  () => editing.value !== null,
  () => ({
    name: editing.value?.item?.name ?? '',
    name_en: editing.value?.item?.name_en ?? '',
  }),
)

/** Creates the category of the window, or saves what was changed in it. */
const submit = () => save({ name: form.name.trim(), name_en: blankToNull(form.name_en) })

/** Moves a category among the others, shown at once and saved. */
function move(from: number, to: number): void {
  // Refused while a write runs: the list must not show an order that will not be saved.
  if (pending.value) return
  const moved = moveItem(categories.value, from, to - from)
  categories.value = moved
  write(() => orderSkillCategories(moved.map(({ id }) => id)), 'Ordre enregistré')
}

/** Actions of a category: only an empty one can be removed. */
const actionsOf = (category: SkillCategory): MenuAction[] => [
  {
    label: 'Modifier',
    icon: Pencil,
    run: () => edit(category.id),
  },
  {
    label: 'Fusionner avec une autre',
    icon: Merge,
    disabled: categories.value.length < 2,
    run: () => startMerge(category.id),
  },
  ...(category.skill_count === 0
    ? [
        {
          label: 'Supprimer',
          icon: Trash2,
          danger: true,
          run: () => {
            clear()
            removing.value = category
          },
        },
      ]
    : []),
]

const mergeTargets = computed(() => categories.value.filter(({ id }) => id !== merging.value?.id))

/** Removes the category confirmed. */
async function remove(): Promise<void> {
  const category = removing.value
  if (
    category &&
    (await write(() => removeSkillCategory(category.id), `${category.name} supprimée`))
  )
    removing.value = null
}
</script>

<template>
  <ReferentialPage new-label="Nouvelle catégorie" @create="edit(null)">
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <p>
      Elles regroupent les compétences sur les CV. Cet ordre est celui des listes de choix : sur un
      CV, le consultant ordonne ses catégories.
    </p>

    <SortableList class="entries" :items="categories" :item-key="(c) => c.id" @move="move">
      <template #default="{ item: category, index }">
        <div class="item-box entry">
          <SortGrip :label="category.name" :index="index" />
          <div class="entry__name">
            <button type="button" class="link-button name" @click="edit(category.id)">
              {{ category.name }}
            </button>
            <span v-if="category.name_en" class="entry-detail" lang="en">{{
              category.name_en
            }}</span>
          </div>
          <span class="hint">{{ countOf(category.skill_count, 'compétence', 'compétences') }}</span>
          <ActionMenu :label="`Actions sur ${category.name}`" :actions="actionsOf(category)" />
        </div>
      </template>
    </SortableList>

    <ReferentialFormDialog
      :open="editing !== null"
      :title="editing?.item ? 'Modifier la catégorie' : 'Nouvelle catégorie'"
      :pending="pending"
      :error="refusal"
      @save="submit"
      @close="editing = null"
    >
      <div class="field">
        <label for="category-name">Nom</label>
        <input
          id="category-name"
          v-model="form.name"
          type="text"
          required
          maxlength="100"
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="category-name-en">Nom anglais (facultatif)</label>
        <input
          id="category-name-en"
          v-model="form.name_en"
          type="text"
          maxlength="100"
          autocomplete="off"
          lang="en"
        />
      </div>
      <p v-if="editing?.item && editing.item.skill_count > 0" class="hint">
        Le nouveau nom apparaît sur les CV maîtres. Les versions déjà partagées ne changent pas.
      </p>
    </ReferentialFormDialog>

    <MergeDialog
      :open="merging !== null"
      title="Fusionner la catégorie"
      :source-name="merging?.name ?? ''"
      :targets="mergeTargets"
      :pending="pending"
      :error="refusal"
      @merge="merge"
      @close="merging = null"
    >
      <template #default="{ target }">
        <template v-if="merging?.skill_count === 0">
          Elle est vide : elle disparaît au profit de « {{ target }} ».
        </template>
        <template v-else-if="merging?.skill_count === 1">
          Sa compétence passe dans « {{ target }} ».
        </template>
        <template v-else>
          Ses {{ merging?.skill_count }} compétences passent dans « {{ target }} ».
        </template>
      </template>
    </MergeDialog>

    <ConfirmDialog
      :open="removing !== null"
      title="Supprimer cette catégorie ?"
      confirm-label="Supprimer la catégorie"
      :confirm-icon="Trash2"
      :cancel-icon="Undo2"
      :pending="pending"
      :error="refusal"
      @confirm="remove"
      @cancel="removing = null"
    >
      <p>
        <b>{{ removing?.name }}</b> ne contient aucune compétence.
      </p>
    </ConfirmDialog>
  </ReferentialPage>
</template>
