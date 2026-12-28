<script setup lang="ts">
/** Levels tab of the referentials: the five levels of the scale, renamed and disabled but never moved. */
import { computed } from 'vue'
import { CircleOff, Pencil, RotateCcw } from '@lucide/vue'
import { skillLevelsAdmin } from '@/api/referentials/skill-levels.api'
import type { SkillLevel } from '@/api/referentials/skill-levels.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import DisableDialog from '@/components/DisableDialog.vue'
import ReferentialFormDialog from '@/components/ReferentialFormDialog.vue'
import ReferentialPage from '@/components/ReferentialPage.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { useReferentialAdmin } from '@/composables/useReferentialAdmin'
import { blankToNull } from '@/utils/form-value'

const { status, refusal, pending, canonical, editing, disabling, edit, save, toggle, disable } =
  useReferentialAdmin(skillLevelsAdmin, { nameOf: (level: SkillLevel) => level.label_fr })

const total = computed(() => canonical.value.length)

/** Actions of a level. */
const actionsOf = (level: SkillLevel): MenuAction[] => [
  { label: 'Modifier', icon: Pencil, run: () => edit(level.id) },
  {
    label: level.active ? 'Désactiver' : 'Réactiver',
    icon: level.active ? CircleOff : RotateCcw,
    danger: level.active,
    run: () => toggle(level.id),
  },
]

const form = useDialogForm(
  () => editing.value !== null,
  () => ({
    label_fr: editing.value?.item?.label_fr ?? '',
    label_en: editing.value?.item?.label_en ?? '',
  }),
)

/** Sends the values of the window. */
function submit(): void {
  save({ label_fr: form.label_fr.trim(), label_en: blankToNull(form.label_en) })
}
</script>

<template>
  <ReferentialPage>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <p>
      Du plus faible au plus fort. Les cinq niveaux sont fixes : on les renomme, on ne les supprime
      pas.
    </p>

    <ul class="entries" aria-label="Niveaux">
      <li v-for="level in canonical" :key="level.id" class="item-box entry">
        <div class="entry__name">
          <button type="button" class="link-button name" @click="edit(level.id)">
            {{ level.label_fr }}
          </button>
          <span v-if="level.label_en" class="entry-detail" lang="en">{{ level.label_en }}</span>
        </div>
        <span class="hint">{{ level.rank }} sur {{ total }}</span>
        <span v-if="!level.active" class="badge">Désactivé</span>
        <ActionMenu :label="`Actions sur ${level.label_fr}`" :actions="actionsOf(level)" />
      </li>
    </ul>

    <ReferentialFormDialog
      :open="editing !== null"
      title="Modifier le niveau"
      :pending="pending"
      :error="refusal"
      @save="submit"
      @close="editing = null"
    >
      <div class="field">
        <label for="level-label-fr">Nom</label>
        <input
          id="level-label-fr"
          v-model="form.label_fr"
          type="text"
          required
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label for="level-label-en">Nom anglais (facultatif)</label>
        <input
          id="level-label-en"
          v-model="form.label_en"
          type="text"
          autocomplete="off"
          lang="en"
        />
      </div>
    </ReferentialFormDialog>

    <DisableDialog
      :name="disabling?.label_fr ?? null"
      :pending="pending"
      :error="refusal"
      @confirm="disable"
      @cancel="disabling = null"
    />
  </ReferentialPage>
</template>
