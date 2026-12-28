<script setup lang="ts">
/** Window of a mission for XPEHO that no commercial entered: its client, job, project and dates; it calls nothing. */
import { computed, ref } from 'vue'
import { Plus, Undo2 } from '@lucide/vue'
import type { ClientName } from '@/api/clients/clients.api'
import type { CvExperience } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'
import MonthField from '@/components/MonthField.vue'
import { useDialogForm } from '@/composables/useDialogForm'
import { clientName, newExperience, NO_MISSION } from '@/services/career'
import { monthPeriodText } from '@/services/period'
import { foldText } from '@/services/text'
import { blankToNull } from '@/utils/form-value'

const props = defineProps<{
  open: boolean
  /** Active clients to choose from. */
  clients: ClientName[]
  /** Missions already on the CV. */
  missions: CvExperience[]
  /** Why the clients could not be read. */
  error: string | null
}>()
const emit = defineEmits<{ save: [mission: CvExperience]; close: [] }>()

/** Choice of a client that is not in the list. */
const OTHER = 'other'

const form = useDialogForm(
  () => props.open,
  () => ({
    client: '',
    clientName: '',
    title: '',
    project: '',
    start: '',
    end: '',
    running: false,
  }),
)
/** Whether the mission was sent with an end before its start. */
const refused = ref(false)
const wrongEnd = computed(() => !form.running && !!form.end && form.end < form.start)

const client = computed(() => props.clients.find(({ id }) => id === form.client))
/** Name of the client, chosen or typed. */
const typedName = computed(() => client.value?.name ?? form.clientName.trim())
/** Mission already on the CV for the same client. */
const known = computed(() =>
  typedName.value
    ? props.missions.find((mission) => foldText(clientName(mission)) === foldText(typedName.value))
    : undefined,
)
/** The project and the months of that mission. */
const knownText = computed(() => {
  if (!known.value) return ''
  const { mission, start_date, end_date } = known.value
  const project = mission?.project_name ? `« ${mission.project_name} », ` : ''
  return `${project}${monthPeriodText(start_date, end_date)}`
})

/** Sends the mission. */
function submit(): void {
  refused.value = wrongEnd.value
  if (wrongEnd.value) return
  emit('save', {
    ...newExperience('mission'),
    company: client.value ? (client.value.cv_name ?? '') : typedName.value,
    title: form.title.trim(),
    start_date: form.start,
    end_date: form.running ? null : form.end,
    mission: {
      ...NO_MISSION,
      client_id: client.value?.id ?? null,
      client_name: typedName.value,
      project_name: blankToNull(form.project),
    },
  })
}
</script>

<template>
  <ModalDialog :open="open" title="Ajouter une mission absente" @close="emit('close')">
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <p>
      Une mission faite pour XPEHO, passée ou en cours, que votre commercial n’a pas saisie dans
      CViP.
    </p>
    <form v-if="open" id="missing-mission-form" @submit.prevent="submit">
      <div class="field">
        <label for="missing-client">Client</label>
        <select id="missing-client" v-model="form.client" required>
          <option value="" disabled>Choisir</option>
          <option v-for="option in clients" :key="option.id" :value="option.id">
            {{ option.name }}
          </option>
          <option :value="OTHER">Il n’est pas dans la liste</option>
        </select>
      </div>
      <div v-if="form.client === OTHER" class="field">
        <label for="missing-client-name">Nom du client</label>
        <input
          id="missing-client-name"
          v-model="form.clientName"
          required
          pattern=".*\S.*"
          maxlength="200"
          autocomplete="off"
          aria-describedby="missing-client-hint"
        />
        <p id="missing-client-hint" class="hint">
          Il apparaîtra sur votre CV tel que vous l’écrivez.
        </p>
      </div>
      <output v-if="known" class="alert">
        Vous avez déjà une mission chez {{ clientName(known) }} : {{ knownText }}. Ajoutez celle-ci
        seulement si elle est différente.
      </output>
      <div class="field-row">
        <div class="field">
          <label for="missing-title">Poste</label>
          <input
            id="missing-title"
            v-model="form.title"
            required
            pattern=".*\S.*"
            maxlength="200"
            autocomplete="off"
          />
        </div>
        <div class="field">
          <label for="missing-project">Projet (facultatif)</label>
          <input id="missing-project" v-model="form.project" maxlength="200" autocomplete="off" />
        </div>
      </div>
      <div class="field-row">
        <MonthField id="missing-start" v-model="form.start" label="Début" required />
        <MonthField v-if="!form.running" id="missing-end" v-model="form.end" label="Fin" required />
      </div>
      <p v-if="refused && wrongEnd" class="field-error" role="alert">
        La fin doit suivre le début.
      </p>
      <label class="check">
        <input v-model="form.running" type="checkbox" />
        J’y travaille toujours
      </label>
      <p v-if="form.running" class="hint">
        Votre commercial sera prévenu, pour la suivre dans Missions.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="missing-mission-form" class="btn btn--primary">
        <Plus aria-hidden="true" :size="16" />Ajouter la mission
      </button>
    </template>
  </ModalDialog>
</template>
