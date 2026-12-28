<script setup lang="ts">
/** One thing waiting on the home page: its sign, what it is about, the answers and « Me le rappeler demain ». */
import {
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  Clock,
  FileClock,
  FileDiff,
  KeyRound,
  Merge,
  ShieldAlert,
  Sparkles,
  Tags,
  UserPlus,
  UserX,
} from '@lucide/vue'
import type { Component } from 'vue'
import CvPreviewButton from '@/components/CvPreviewButton.vue'
import LinkedText from '@/components/LinkedText.vue'
import WaitingCard from '@/components/WaitingCard.vue'
import type { HomeTask } from '@/services/home'

/** Answer to a task. */
export interface TaskAnswer {
  label: string
  /** The same verb carries the same sign everywhere. */
  icon?: Component
  run: () => unknown
}

defineProps<{
  task: HomeTask
  /** Answers, the expected one first. */
  answers: TaskAnswer[]
  /** CV that can be looked at without leaving the page. */
  preview?: { label: string; title: string; load: () => Promise<string | null> }
}>()
const emit = defineEmits<{ later: [] }>()

/** Sign of each kind of task. */
const ICONS: Record<HomeTask['kind'], Component> = {
  locked: ShieldAlert,
  request: UserPlus,
  declared: BriefcaseBusiness,
  closing: CalendarClock,
  ending: CalendarRange,
  outdated: FileDiff,
  describe: BriefcaseBusiness,
  twin: Merge,
  bare: Sparkles,
  confirm: CalendarCheck,
  idle: UserX,
  stale: FileClock,
  review: Sparkles,
  uncategorised: Tags,
  dormant: KeyRound,
}
</script>

<template>
  <WaitingCard>
    <template #icon><component :is="ICONS[task.kind]" :size="20" /></template>
    <p>
      <strong><LinkedText :parts="task.titleParts" /></strong>
    </p>
    <p><LinkedText :parts="task.detailParts" /></p>
    <template #actions>
      <CvPreviewButton
        v-if="preview"
        v-bind="preview"
        button-class="btn--soft"
        :accessible-name="`${preview.label} : ${task.title}`"
      />
      <button
        v-for="(answer, index) in answers"
        :key="answer.label"
        type="button"
        :class="['btn', { 'btn--soft': index === 0 && !preview }]"
        :aria-label="`${answer.label} : ${task.title}`"
        @click="answer.run"
      >
        <component :is="answer.icon" v-if="answer.icon" aria-hidden="true" :size="16" />
        {{ answer.label }}
      </button>
      <button
        type="button"
        class="btn btn--icon"
        :aria-label="`Me le rappeler demain : ${task.title}`"
        title="Me le rappeler demain"
        @click="emit('later')"
      >
        <Clock aria-hidden="true" :size="18" />
      </button>
    </template>
  </WaitingCard>
</template>
