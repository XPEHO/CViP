<script setup lang="ts">
/** Mission of the signed-in consultant: what the commercial entered, read only, and the form of what the consultant did. */
import { Save } from '@lucide/vue'
import { ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { getMyMission, saveContribution } from '@/api/missions/missions.api'
import type { Contribution, OwnMission } from '@/api/missions/missions.api'
import { suggestSkillNames } from '@/api/referentials/skills.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import DescribedBadge from '@/components/DescribedBadge.vue'
import MarkdownText from '@/components/MarkdownText.vue'
import PeriodBadge from '@/components/PeriodBadge.vue'
import SkillPicker from '@/components/SkillPicker.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useEntryDraft } from '@/composables/useEntryDraft'
import { RouteName } from '@/router/route-name'
import { missionPeriodText } from '@/services/period'
import { blankToNull } from '@/utils/form-value'

const props = defineProps<{ id: string }>()

const { status, pending, attempt } = useActionStatus()
const mission = ref<OwnMission | null>(null)
const picker = ref<InstanceType<typeof SkillPicker> | null>(null)
const { draft, reset, guard } = useEntryDraft(() => ({
  team_context: '',
  achievements: '',
  skills: [] as string[],
}))

/** Shows a mission from the server, its form in the saved state. */
function show(loaded: OwnMission): void {
  mission.value = loaded
  reset({
    team_context: loaded.team_context ?? '',
    achievements: loaded.achievements,
    skills: [...loaded.skills],
  })
}

/** Saves what the consultant typed. */
async function save(): Promise<void> {
  picker.value?.commit()
  const values: Contribution = {
    team_context: blankToNull(draft.value.team_context),
    achievements: draft.value.achievements.trim(),
    skills: draft.value.skills,
  }
  await attempt(async () => show(await saveContribution(props.id, values)), 'Mission enregistrée.')
}

watch(
  () => props.id,
  (id) => attempt(async () => show(await getMyMission(id))),
  { immediate: true },
)
</script>

<template>
  <section class="page">
    <template v-if="mission">
      <header class="page-header">
        <div>
          <nav class="page-header__eyebrow" aria-label="Fil d’Ariane">
            <RouterLink :to="{ name: RouteName.MyMissions }">Mes missions</RouterLink>
            /
            <span aria-current="page">{{ mission.project_name }}</span>
          </nav>
          <h1>{{ mission.project_name }}</h1>
          <p class="page-header__subtitle tags">
            <PeriodBadge :status="mission.status" />
            <DescribedBadge :described="mission.described" />
          </p>
        </div>
      </header>

      <section class="card" aria-labelledby="mission-title">
        <h2 id="mission-title">La mission</h2>
        <p class="hint">
          Renseigné par {{ mission.created_by_name }} le
          {{ new Date(mission.created_at).toLocaleDateString('fr-FR') }}. Pour une correction,
          adressez-vous au responsable d’affaires.
        </p>
        <dl>
          <div>
            <dt>Client</dt>
            <dd>{{ mission.client_name }}</dd>
          </div>
          <div v-if="mission.sector_name">
            <dt>Secteur</dt>
            <dd>{{ mission.sector_name }}</dd>
          </div>
          <div>
            <dt>Responsable d’affaires</dt>
            <dd>{{ mission.owner_name }}</dd>
          </div>
          <div>
            <dt>Mon rôle</dt>
            <dd>{{ mission.role }}</dd>
          </div>
          <div>
            <dt>Période</dt>
            <dd>{{ missionPeriodText(mission) }}</dd>
          </div>
          <div>
            <dt>Taux d’occupation</dt>
            <dd>{{ mission.occupancy }} %</dd>
          </div>
        </dl>
        <h3>Le projet</h3>
        <MarkdownText :text="mission.project_description || 'Aucune description.'" />
        <ul v-if="mission.project_skills.length" class="tags" aria-label="Produits et technologies">
          <li v-for="skill in mission.project_skills" :key="skill" class="badge">{{ skill }}</li>
        </ul>
      </section>

      <form class="card" aria-labelledby="contribution-title" @submit.prevent="save">
        <h2 id="contribution-title">Ma contribution</h2>
        <div class="field">
          <label for="team-context">Contexte de l’équipe (facultatif)</label>
          <input
            id="team-context"
            v-model="draft.team_context"
            type="text"
            maxlength="500"
            autocomplete="off"
            aria-describedby="team-context-hint"
          />
          <span id="team-context-hint" class="hint">
            Par exemple : équipe agile de 8 personnes.
          </span>
        </div>
        <div class="field">
          <label for="achievements">Mes réalisations</label>
          <textarea
            id="achievements"
            v-model="draft.achievements"
            rows="8"
            aria-describedby="achievements-hint"
          ></textarea>
          <span id="achievements-hint" class="hint">
            Ce que vous avez fait, une réalisation par ligne.
          </span>
        </div>
        <SkillPicker
          id="mission-skill"
          ref="picker"
          v-model="draft.skills"
          label="Compétences mobilisées"
          :suggest="suggestSkillNames"
        />
        <button class="btn btn--primary" type="submit" :disabled="pending">
          <Save aria-hidden="true" :size="16" />Enregistrer ma contribution
        </button>
      </form>
    </template>

    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <ConfirmDialog
      :open="guard.asking.value"
      title="Quitter sans enregistrer ?"
      confirm-label="Quitter sans enregistrer"
      cancel-label="Rester sur la page"
      @confirm="guard.leave"
      @cancel="guard.stay"
    >
      Votre contribution n’est pas enregistrée : elle sera perdue si vous quittez cette page.
    </ConfirmDialog>
  </section>
</template>

<style scoped lang="scss">
.tags {
  margin-top: 0.5rem;
}

dl {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  gap: 0.75rem 1.25rem;
  margin: 0.75rem 0 0;

  dt {
    color: var(--color-muted);
    font-size: 0.75rem;
  }

  dd {
    margin: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
}

h3 {
  margin: 1rem 0 0.25rem;
  font-size: 0.9375rem;
}
</style>
