<script setup lang="ts">
/** Degrees, certifications and languages of a version, read only: each of the three lists is shown or hidden as a whole. */
import { computed } from 'vue'
import type { CvContent, CvLayout } from '@/api/cv/cv.api'
import { TRAINING_SECTIONS } from '@/services/version-draft'
import { languageName } from '@/services/version-diff'

const props = defineProps<{ content: CvContent; layout: CvLayout }>()
const emit = defineEmits<{ toggle: [section: (typeof TRAINING_SECTIONS)[number]] }>()

/** Origin of a degree or a certification: who gave it, and the year. */
const origin = (...parts: (string | number | null | undefined)[]): string =>
  parts.filter(Boolean).join(', ')

/** Lists that hold something, each with its entries (a name, and where it comes from) or, for the languages, one line. */
const lists = computed(() => {
  const { education, certifications, languages } = props.content
  return [
    {
      id: TRAINING_SECTIONS[0],
      title: 'Formations',
      entries: education.map(({ degree, school, year }) => ({
        name: degree,
        detail: origin(school, year),
      })),
      text: '',
    },
    {
      id: TRAINING_SECTIONS[1],
      title: 'Certifications',
      entries: certifications.map(({ title, organization, obtained_on }) => ({
        name: title,
        detail: origin(organization, obtained_on?.slice(0, 4)),
      })),
      text: '',
    },
    {
      id: TRAINING_SECTIONS[2],
      title: 'Langues',
      entries: [],
      text: languages.map(({ code, level }) => `${languageName(code)}, ${level}`).join('. '),
    },
  ].filter(({ entries, text }) => entries.length > 0 || text)
})
</script>

<template>
  <div v-for="{ id, title, entries, text } in lists" :key="id" class="list">
    <label class="check">
      <input type="checkbox" :checked="!layout.hidden.includes(id)" @change="emit('toggle', id)" />
      <span><span class="visually-hidden">Afficher </span>{{ title }}</span>
    </label>
    <p v-if="text">{{ text }}</p>
    <ul v-else>
      <li v-for="(entry, i) in entries" :key="i">
        <strong>{{ entry.name }}</strong>
        <span v-if="entry.detail" class="entry-detail">{{ entry.detail }}</span>
      </li>
    </ul>
  </div>
  <p class="hint">Repris du CV maître, sans modification possible ici.</p>
</template>

<style scoped lang="scss">
.list {
  ul,
  p {
    margin: 0.125rem 0 0;
    // In line with the words of the checkbox.
    padding: 0 0 0 1.75rem;
  }

  ul {
    display: grid;
    gap: 0.5rem;
    list-style: none;
  }
}
</style>
