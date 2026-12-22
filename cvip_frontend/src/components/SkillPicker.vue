<script setup lang="ts">
/** List of skill names that can be added, with suggestions of the referential, and removed. */
import { nextTick, ref } from 'vue'
import ComboboxInput from '@/components/ComboboxInput.vue'
import { skillKey } from '@/services/skills'

const props = defineProps<{
  /** Id of the field where a skill is typed. */
  id: string
  label: string
  /** Names of the referential skills matching a query. */
  suggest: (query: string) => Promise<string[]>
}>()
const skills = defineModel<string[]>({ required: true })

const typed = ref('')
const root = ref<HTMLElement | null>(null)

/** Puts the focus back in the field. */
async function focusField(): Promise<void> {
  await nextTick()
  root.value?.querySelector('input')?.focus()
}

/** Adds the skill typed, unless it is blank or already in the list, and empties the field. */
function commit(): void {
  const name = typed.value.trim()
  typed.value = ''
  if (!name || skills.value.some((skill) => skillKey(skill) === skillKey(name))) return
  skills.value = [...skills.value, name]
}

/** Adds the skill typed and stays in the field for the next one. */
function add(): void {
  commit()
  void focusField()
}

/** Removes a skill; its button is gone, so the focus goes to the field. */
function remove(name: string): void {
  skills.value = skills.value.filter((skill) => skill !== name)
  void focusField()
}

/** Enter adds the skill instead of submitting the form, unless the list of suggestions has just used the key. */
function onEnter(event: KeyboardEvent): void {
  if (event.defaultPrevented || !typed.value.trim()) return
  event.preventDefault()
  add()
}

defineExpose({
  /** Adds what is still typed: the form calls it before sending, so a skill without a click on « Ajouter » is kept. */
  commit,
})
</script>

<template>
  <div ref="root" class="field">
    <label :for="props.id">{{ label }}</label>
    <div class="picker">
      <ComboboxInput
        :id="props.id"
        v-model="typed"
        class="picker__input"
        :suggest="props.suggest"
        :described-by="`${props.id}-hint`"
        @keydown.enter="onEnter"
      />
      <button class="btn picker__add" type="button" @click="add">
        Ajouter <span class="visually-hidden">la compétence</span>
      </button>
    </div>
    <span :id="`${props.id}-hint`" class="hint">
      Choisissez dans le référentiel ; un nom inconnu y sera ajouté.
    </span>
    <ul v-if="skills.length" class="chosen" aria-label="Compétences choisies">
      <li v-for="skill in skills" :key="skill" class="badge">
        {{ skill }}
        <button type="button" :aria-label="`Retirer ${skill}`" @click="remove(skill)">
          <span aria-hidden="true">×</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.picker {
  display: flex;
  gap: 0.5rem;

  &__input {
    flex: 1;
    min-width: 0;
  }

  &__add {
    min-height: 2.75rem;
  }
}

.chosen {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin: 0;
  padding: 0;
  list-style: none;

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding-block: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  button {
    min-width: 1.75rem;
    min-height: 1.75rem;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 1rem;
    cursor: pointer;
  }
}
</style>
