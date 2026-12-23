<script setup lang="ts">
/** Screen of a version: its bar (name, status, client, actions), a panel and the CV side by side, one at a time on a narrow screen. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { STATUS_LABELS } from '@/api/cv/cv.api'
import type { CvVersion, VersionStatus } from '@/api/cv/cv.api'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { countOf } from '@/services/text'

/** Side shown on a narrow screen. */
export type WorkspaceTab = 'panel' | 'sheet'

const props = defineProps<{
  version: CvVersion
  /** Estimated number of pages of the CV. */
  pages: number | null
  /** Name of the panel on a narrow screen. */
  panelLabel: string
}>()
const tab = defineModel<WorkspaceTab>('tab', { required: true })
defineSlots<{
  /** Under the name: whether the changes are saved. */
  state?: () => unknown
  actions?: () => unknown
  /** Under the bar, over the whole width. */
  notices?: () => unknown
  panel: () => unknown
  sheet: () => unknown
}>()

/** Colour of the badge of each status. */
const BADGES: Record<VersionStatus, string> = {
  draft: '',
  ready: 'badge--primary',
  sent: 'badge--success',
  archived: 'badge--warning',
}

const consultant = computed(() => fullName(props.version.content))
const tabs = computed<{ id: WorkspaceTab; label: string }[]>(() => [
  { id: 'panel', label: props.panelLabel },
  { id: 'sheet', label: 'Voir le CV' },
])
</script>

<template>
  <section class="workspace">
    <header class="bar">
      <div class="bar__name">
        <nav class="bar__path" aria-label="Fil d’Ariane">
          <RouterLink :to="{ name: RouteName.Consultants }">Consultants</RouterLink>
          <span aria-hidden="true">/</span>
          <RouterLink
            :to="{ name: RouteName.ConsultantVersions, params: { id: version.consultant_id } }"
            >{{ consultant }}</RouterLink
          >
          <span aria-hidden="true">/</span>
          <span>Version</span>
        </nav>
        <div class="bar__title">
          <h1>{{ version.name }}</h1>
          <span :class="['badge', BADGES[version.status]]">{{
            STATUS_LABELS[version.status]
          }}</span>
          <span v-if="version.client" class="hint">pour {{ version.client.name }}</span>
          <span v-if="pages" class="hint">Environ {{ countOf(pages, 'page', 'pages') }}</span>
        </div>
      </div>
      <div class="bar__actions">
        <slot name="state" />
        <slot name="actions" />
      </div>
      <fieldset class="bar__tabs" aria-label="Partie affichée">
        <button
          v-for="{ id, label } in tabs"
          :key="id"
          type="button"
          :aria-pressed="tab === id"
          @click="tab = id"
        >
          {{ label }}
        </button>
      </fieldset>
    </header>
    <div v-if="$slots.notices" class="workspace__notices"><slot name="notices" /></div>
    <div :class="['work', `work--${tab}`]">
      <div class="work__panel"><slot name="panel" /></div>
      <!-- Focusable so that the keyboard can scroll it. -->
      <section class="work__sheet" aria-label="Aperçu du CV" tabindex="0">
        <slot name="sheet" />
      </section>
    </div>
  </section>
</template>

<style scoped lang="scss">
// Below this width, the panel and the CV take turns.
$narrow: 67.5rem;
// Below this one, the top bar of the application stays over the page.
$frame-narrow: 56.25rem;
$phone: 40rem;
// Height from which the bar of the page stays over it.
$tall: 40rem;

.workspace {
  // What stays over the page once scrolled: a section brought into view stops under it.
  --sticky-offset: 0.25rem;

  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  height: 100dvh;

  &__notices {
    grid-row: 2;
    padding: 0.75rem 1.75rem 0;

    > :deep(*) {
      margin: 0 0 0.5rem;
    }
  }

  @media (width <= $narrow) {
    display: block;
    height: auto;

    &__notices {
      padding-inline: 1rem;
    }

    @media (height >= $tall) {
      --sticky-offset: 12rem;
    }
  }

  @media (width <= $frame-narrow) and (height < $tall) {
    --sticky-offset: calc(var(--topbar-height) + 0.25rem);
  }
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.875rem;
  padding: 0.75rem 1.75rem;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);

  &__name {
    flex: 1;
    min-width: 0;
  }

  &__path {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    color: var(--color-muted);
    font-size: 0.875rem;

    a {
      font-weight: 700;
      text-underline-offset: 2px;
    }
  }

  &__title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.625rem;

    h1 {
      margin: 0;
      font-size: 1.375rem;
      letter-spacing: -0.015em;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }

    .hint {
      font-weight: 500;
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.625rem;
  }

  &__tabs {
    display: none;
    gap: 0.125rem;
    min-width: 0;
    margin: 0;
    padding: 0.1875rem;
    border: 0;
    border-radius: 0.5625rem;
    background: #dbe3ee;

    button {
      min-height: 2.125rem;
      padding: 0.25rem 0.75rem;
      border: 0;
      border-radius: 0.4375rem;
      background: none;
      color: var(--color-text-soft);
      font: inherit;
      font-size: 0.875rem;
      font-weight: 700;
      cursor: pointer;

      &:hover {
        background: #eaf0f7;
      }

      &[aria-pressed='true'] {
        background: var(--color-surface);
        color: var(--color-text);
        box-shadow: 0 1px 3px rgb(6 25 75 / 20%);
      }
    }
  }

  @media (width <= $narrow) {
    &__tabs {
      display: flex;
    }

    // Kept over the page, unless it would hide most of a short or strongly zoomed window.
    @media (height >= $tall) {
      position: sticky;
      top: 0;
      z-index: 4;
    }
  }

  @media (width <= $frame-narrow) {
    // Under the top bar of the application.
    top: var(--topbar-height);
  }

  @media (width <= $phone) {
    gap: 0.5rem;
    padding: 0.625rem 0.875rem;

    &__name {
      flex-basis: 100%;
    }

    // The entry « Consultants » of the bottom bar goes back.
    &__path {
      display: none;
    }

    &__actions {
      gap: 0.3125rem;

      :deep(.btn:not(.btn--icon)) {
        padding-inline: 0.625rem;
      }
    }
  }
}

.work {
  grid-row: 3;
  display: grid;
  grid-template-columns: minmax(25rem, 30rem) minmax(0, 1fr);
  min-height: 0;

  &__panel,
  &__sheet {
    min-width: 0;
    overflow-y: auto;
    padding: 1.125rem 1.75rem 3.75rem;
  }

  &__panel {
    display: grid;
    gap: 0.5625rem;
    align-content: start;
    padding: 1.125rem 0.875rem 3.75rem 1.625rem;
    border-right: 1px solid var(--color-border);
    background: var(--color-surface);

    > :deep(p) {
      margin: 0;
    }
  }

  &__sheet {
    // The frame of the CV brings the rest of the margin.
    padding-inline: 0.75rem;

    &:focus-visible {
      outline-offset: -3px;
    }
  }

  @media (width <= $narrow) {
    display: block;

    &__panel,
    &__sheet {
      overflow: visible;
      padding: 1rem 1rem 2.5rem;
    }

    &__panel {
      border: 0;
      background: none;
    }

    &--panel .work__sheet,
    &--sheet .work__panel {
      display: none;
    }
  }
}
</style>
