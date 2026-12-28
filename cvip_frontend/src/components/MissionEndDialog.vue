<script setup lang="ts">
/** Window that ends a mission: it asks for the day it actually ended. */
import { ref, watch } from 'vue'
import { Undo2, Flag } from '@lucide/vue'
import type { Mission } from '@/api/missions/missions.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { localDate } from '@/utils/date'

const props = defineProps<{
  /** Mission to end; `null` while the window is closed. */
  mission: Mission | null
  pending: boolean
  /** Why the save was refused. */
  error: string | null
}>()
const emit = defineEmits<{ save: [endOn: string]; close: [] }>()

const endOn = ref('')
watch(
  () => props.mission,
  (mission) => {
    if (!mission) return
    // Today, unless the mission has not started yet: it cannot end before.
    endOn.value = localDate(new Date())
    if (endOn.value < mission.start_on) endOn.value = mission.start_on
  },
  { immediate: true },
)
</script>

<template>
  <ModalDialog :open="mission !== null" title="Terminer la mission" @close="emit('close')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="mission" id="mission-end-form" @submit.prevent="emit('save', endOn)">
      <div class="field">
        <label for="mission-end">Fin réelle</label>
        <input id="mission-end" v-model="endOn" type="date" required :min="mission.start_on" />
      </div>
      <p class="hint">Sur le CV du consultant, « En cours » laisse place à cette date.</p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="mission-end-form" class="btn btn--primary" :disabled="pending">
        <Flag aria-hidden="true" :size="16" />Terminer
      </button>
    </template>
  </ModalDialog>
</template>
