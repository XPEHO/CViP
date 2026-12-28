<script setup lang="ts">
/** Window that asks before reuniting a mission present twice on the CV, saying what stays. */
import { Merge, Undo2 } from '@lucide/vue'
import type { CvExperience } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { clientName } from '@/services/career'
import { monthPeriodText } from '@/services/period'

defineProps<{
  /** Mission of the commercial that stays; none while the window is closed. */
  mission?: CvExperience | undefined
  open: boolean
}>()
const emit = defineEmits<{ confirm: []; close: [] }>()
</script>

<template>
  <ModalDialog :open="open" title="Réunir les deux missions ?" @close="emit('close')">
    <template v-if="mission">
      <p>
        Il restera une seule mission chez <b>{{ clientName(mission) }}</b> :
      </p>
      <ul>
        <li>
          poste, projet et dates saisis par votre commercial : {{ mission.title }}, «
          {{ mission.mission?.project_name }} »,
          {{ monthPeriodText(mission.start_date, mission.end_date) }}
        </li>
        <li>votre texte, vos compétences et le contexte de l’équipe</li>
      </ul>
    </template>
    <template #actions>
      <button type="button" class="btn" data-autofocus @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Ne rien changer
      </button>
      <button type="button" class="btn btn--primary" @click="emit('confirm')">
        <Merge aria-hidden="true" :size="16" />Réunir
      </button>
    </template>
  </ModalDialog>
</template>
