<script setup lang="ts">
/** Master CV form: title, summary, AI expertise, experiences, languages and sectors (skills, degrees and certifications have their own screens). */
import { CEFR_LEVELS as CEFR, EXPERIENCE_KIND_LABELS } from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import { moveItem, splitList } from '@/services/list'
import { numberOrNull, textOrNull } from '@/utils/form-value'

const content = defineModel<CvContent>({ required: true })
defineSlots<{
  /** End of the main column: the degrees and certifications, edited on their own screen. */
  training?: () => unknown
  /** Top of the side column: the skills, edited on their own screen. */
  skills?: () => unknown
}>()

/** Moves an experience up (-1) or down (+1). */
function move(index: number, delta: number): void {
  content.value.experiences = moveItem(content.value.experiences, index, delta)
}
</script>

<template>
  <div class="cv-form__main">
    <fieldset class="card">
      <legend>Identité & synthèse</legend>
      <p class="identity">{{ content.first_name }} {{ content.last_name }}</p>
      <div class="row">
        <div class="field">
          <label for="job-title">Intitulé de poste</label>
          <input id="job-title" v-model="content.job_title" type="text" />
        </div>
        <div class="field field--narrow">
          <label for="years">Années d'expérience</label>
          <input
            id="years"
            :value="content.years_of_experience ?? ''"
            type="number"
            min="0"
            max="60"
            @input="content.years_of_experience = numberOrNull($event)"
          />
        </div>
      </div>
      <div class="field">
        <label for="summary">Résumé</label>
        <textarea id="summary" v-model="content.summary" aria-describedby="markdown-hint" />
        <span id="markdown-hint" class="hint"
          >Mise en forme : **gras**, *italique*, listes avec « - ».</span
        >
      </div>
    </fieldset>

    <fieldset class="card">
      <legend>Expertise IA</legend>
      <div class="field">
        <label for="ai-expertise">Usage professionnel de l'IA</label>
        <textarea
          id="ai-expertise"
          v-model="content.ai_expertise"
          aria-describedby="ai-expertise-hint markdown-hint"
        />
        <span id="ai-expertise-hint" class="hint"
          >Outils, pratiques et gains obtenus en mission (développement augmenté, revue,
          tests…).</span
        >
      </div>
    </fieldset>

    <fieldset class="card">
      <legend>Expériences</legend>
      <div v-for="(experience, i) in content.experiences" :key="i" class="experience">
        <div class="field field--kind">
          <label :for="`kind-${i}`">Type</label>
          <select :id="`kind-${i}`" v-model="experience.kind">
            <option v-for="(label, kind) in EXPERIENCE_KIND_LABELS" :key="kind" :value="kind">
              {{ label }}
            </option>
          </select>
        </div>
        <div class="row">
          <div class="field">
            <label :for="`company-${i}`">Entreprise ou client</label>
            <input :id="`company-${i}`" v-model="experience.company" type="text" required />
          </div>
          <div class="field">
            <label :for="`title-${i}`">Rôle</label>
            <input :id="`title-${i}`" v-model="experience.title" type="text" required />
          </div>
          <div class="field">
            <label :for="`start-${i}`">Début</label>
            <input :id="`start-${i}`" v-model="experience.start_date" type="date" required />
          </div>
          <div class="field">
            <label :for="`end-${i}`">Fin (vide si en cours)</label>
            <input
              :id="`end-${i}`"
              :value="experience.end_date ?? ''"
              type="date"
              @input="experience.end_date = textOrNull($event)"
            />
          </div>
        </div>
        <div class="field">
          <label :for="`description-${i}`">Tâches réalisées</label>
          <textarea :id="`description-${i}`" v-model="experience.description" />
        </div>
        <div class="field">
          <label :for="`env-${i}`">Environnement technique (séparé par des virgules)</label>
          <input
            :id="`env-${i}`"
            :value="experience.skills.join(', ')"
            type="text"
            @change="experience.skills = splitList(($event.target as HTMLInputElement).value)"
          />
        </div>
        <div class="actions">
          <button
            type="button"
            class="btn btn--small"
            :aria-label="`Monter l’expérience ${experience.title || i + 1}`"
            @click="move(i, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="btn btn--small"
            :aria-label="`Descendre l’expérience ${experience.title || i + 1}`"
            @click="move(i, 1)"
          >
            ↓
          </button>
          <button type="button" class="btn btn--small" @click="content.experiences.splice(i, 1)">
            Retirer
          </button>
        </div>
      </div>
      <button
        type="button"
        class="btn"
        @click="
          content.experiences.push({
            kind: 'mission',
            company: '',
            title: '',
            start_date: '',
            end_date: null,
            description: '',
            skills: [],
          })
        "
      >
        Ajouter une expérience
      </button>
    </fieldset>

    <slot name="training" />
  </div>
  <div class="cv-form__side">
    <slot name="skills" />

    <fieldset class="card">
      <legend>Langues</legend>
      <div v-for="(language, i) in content.languages" :key="i" class="row">
        <div class="field">
          <label :for="`lang-${i}`">Code de langue (ISO, ex. en)</label>
          <input :id="`lang-${i}`" v-model="language.code" type="text" maxlength="2" required />
        </div>
        <div class="field">
          <label :for="`lang-level-${i}`">Niveau CECRL</label>
          <select :id="`lang-level-${i}`" v-model="language.level">
            <option v-for="level in CEFR" :key="level" :value="level">{{ level }}</option>
          </select>
        </div>
        <button type="button" class="btn btn--small" @click="content.languages.splice(i, 1)">
          Retirer
        </button>
      </div>
      <button type="button" class="btn" @click="content.languages.push({ code: '', level: 'B2' })">
        Ajouter une langue
      </button>
    </fieldset>

    <fieldset class="card">
      <legend>Secteurs & centres d'intérêt</legend>
      <div class="field">
        <label for="sectors">Secteurs d'activité (référentiel, séparés par des virgules)</label>
        <input
          id="sectors"
          :value="content.sectors.join(', ')"
          type="text"
          @change="content.sectors = splitList(($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="field">
        <label for="interests">Centres d'intérêt</label>
        <textarea id="interests" v-model="content.interests" />
      </div>
    </fieldset>
  </div>
</template>

<style scoped lang="scss">
// The two columns are the roots of this component; the parent form lays them out side by side.
.cv-form__main,
.cv-form__side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;

  .card {
    margin-bottom: 0;
  }
}

// Narrow column: name on its own line, the other fields side by side, a rule between entries.
.cv-form__side .row {
  padding-bottom: 0.75rem;
  margin-bottom: 0.75rem;
  border-bottom: 1px solid var(--color-border-soft);

  .field {
    flex: 1 1 6rem;
    margin-bottom: 0;

    &:first-child {
      flex-basis: 100%;
    }
  }
}

.identity {
  margin: 0 0 1rem;
  font-size: 1.125rem;
  font-weight: 700;
}

.field--narrow {
  flex: 0 1 10rem;
}

.field--kind {
  max-width: 16rem;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
  margin-bottom: 0.5rem;

  .field {
    flex: 1 1 10rem;
  }
}

.experience {
  border-bottom: 1px solid var(--color-border);
  padding-bottom: 0.75rem;
  margin-bottom: 0.75rem;
}
</style>
