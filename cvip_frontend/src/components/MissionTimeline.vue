<script setup lang="ts">
/** Missions on the months to come, one row per consultant or per mission. */
import type { RouteLocationRaw } from 'vue-router'
import MissionBar from '@/components/MissionBar.vue'
import MissionRowHead from '@/components/MissionRowHead.vue'
import { RouteName } from '@/router/route-name'
import { TIMELINE_MONTHS } from '@/services/mission-timeline'
import type { TimelineBar, TimelineRow } from '@/services/mission-timeline'

const props = defineProps<{
  rows: TimelineRow[]
  head: { years: string; months: string[] }
  /** Heading of the first column, read out. */
  heading: string
  /** Whether the user may open the projects. */
  opensProjects: boolean
}>()

/** Height of a bar and its gap, in rem. */
const STEP = 2.375
/** Least width of a bar, in rem: seen and clicked however near its end is, and kept inside the months however far its start. */
const MIN_WIDTH = 2

/** Sheet of the consultant of a row. */
const consultantOf = (row: TimelineRow): RouteLocationRaw => ({
  name: RouteName.ConsultantVersions,
  params: { id: row.consultantId },
})

/** Page a bar opens: the project, or the consultant who has none; the manager does not open the projects. */
function targetOf(row: TimelineRow, bar: TimelineBar): RouteLocationRaw | undefined {
  if (bar.projectId === null) return consultantOf(row)
  return props.opensProjects
    ? { name: RouteName.Project, params: { id: bar.projectId } }
    : undefined
}
</script>

<template>
  <section class="frame" tabindex="0" aria-label="Missions sur les mois à venir">
    <table>
      <thead>
        <tr>
          <th scope="col">
            <span class="visually-hidden">{{ heading }}, </span>{{ head.years }}
          </th>
          <th v-for="month in head.months" :key="month" scope="col">{{ month }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <th scope="row">
            <MissionRowHead :row="row" :to="consultantOf(row)" />
          </th>
          <td
            class="track"
            :colspan="TIMELINE_MONTHS"
            :style="{ height: `${0.875 + row.bars.length * STEP}rem` }"
          >
            <MissionBar
              v-for="(bar, index) in row.bars"
              :key="bar.key"
              :bar="bar"
              :to="targetOf(row, bar)"
              :style="{
                left: `min(${bar.left}%, 100% - ${MIN_WIDTH}rem)`,
                minWidth: `${MIN_WIDTH}rem`,
                width: `${bar.width}%`,
                top: `${0.5625 + index * STEP}rem`,
              }"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped lang="scss">
.frame {
  // Positioned: the hidden texts of the bars must not widen the page.
  position: relative;
  overflow-x: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}

table {
  width: 100%;
  min-width: 48rem;
  border-collapse: collapse;
  table-layout: fixed;
}

th,
td {
  padding: 0;
  border-bottom: 1px solid var(--color-border-soft);
  text-align: left;
  vertical-align: middle;
}

thead th {
  padding: 0.5625rem 0.375rem;
  color: var(--color-muted);
  font-size: 0.8125rem;
  font-weight: 700;

  &:first-child {
    color: var(--color-text);
    font-size: inherit;
  }
}

tbody tr:last-child > * {
  border-bottom: 0;
}

th:first-child {
  width: 13.125rem;
  padding: 0.5625rem 1rem;
  color: var(--color-text);
  overflow-wrap: anywhere;
}

.track {
  position: relative;
  background: repeating-linear-gradient(
    90deg,
    var(--color-border-soft) 0 1px,
    transparent 1px calc(100% / 8)
  );
}

@media (width <= 48rem) {
  table {
    min-width: 40rem;
  }

  th:first-child {
    width: 9.375rem;
    padding-inline: 0.625rem;
  }
}
</style>
