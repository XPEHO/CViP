<script setup lang="ts">
/** Shared layout: skip link, folding side bar (bottom bar on a phone) with the search, « Créer », the navigation of the user and their account menu, and the current view. */
import PasswordDialog from '@/components/PasswordDialog.vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeftRight,
  FileText,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
} from '@lucide/vue'
import { ROLE_LABELS } from '@/api/auth/auth.api'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import NewVersionHost from '@/components/NewVersionHost.vue'
import PersonAvatar from '@/components/PersonAvatar.vue'
import SearchPalette from '@/components/SearchPalette.vue'
import ToastMessage from '@/components/ToastMessage.vue'
import { useAnnouncer } from '@/composables/useAnnouncer'
import { useCreateActions } from '@/composables/useCreateActions'
import { useStoredFlag } from '@/composables/useStoredFlag'
import { canOpen } from '@/router/home'
import { currentOf, navigationFor } from '@/router/navigation'
import { RouteName } from '@/router/route-name'
import type { HomeSource } from '@/services/home'
import { useHomeStore } from '@/stores/home'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()
const route = useRoute()
const { announcement } = useAnnouncer()

/** Choice of the user for most pages, and for the wide ones, which open with the bar folded. */
const foldedElsewhere = useStoredFlag('cvip.sidebar-folded')
const unfoldedOnWide = ref(false)
const folded = computed({
  get: () => (route.meta.wide ? !unfoldedOnWide.value : foldedElsewhere.value),
  set: (value) => {
    if (route.meta.wide) unfoldedOnWide.value = !value
    else foldedElsewhere.value = value
  },
})
const foldLabel = computed(() => (folded.value ? 'Déplier le menu' : 'Replier le menu'))

// A bound URL: the compiler would turn a literal `src` into a module import, and this file is served as is from `public/`.
const logoUrl = '/cvip-logo-dark.svg'

/** Navigation of the signed-in user, read from the access rules of the routes; empty until their password is their own. */
const navigation = computed(() => {
  const user = session.user
  if (!user || user.must_change_password) return []
  return navigationFor((name) => canOpen(user, router.resolve({ name }).meta.access))
})
const entries = computed(() => navigation.value.flatMap((group) => group.entries))

// The counter of « Accueil »: the home page reads its own tasks, the other pages keep the number up to date.
const home = useHomeStore()
/** Pages that read one of the lists of the home page themselves. */
const OWN_LIST: Partial<Record<RouteName, HomeSource>> = {
  [RouteName.Shares]: 'requests',
  [RouteName.SkillsReferential]: 'reviews',
}
watch(
  () => [session.user?.id, session.user?.must_change_password, route.name] as const,
  ([id, , shown]) => {
    if (!id) home.clear()
    else if (shown && shown !== RouteName.Home)
      void home.load({ except: OWN_LIST[shown as RouteName] })
  },
  { immediate: true },
)
/** Number of things waiting, on the entry that lists them. */
const countFor = (name: RouteName): number => (name === RouteName.Home ? home.tasks.length : 0)
/** What the number says, read after the name of the entry. */
const countText = (name: RouteName): string => `${countFor(name)} à traiter`
/** Name of an entry followed by its number, for a button that shows neither in full. */
const labelOf = (label: string, name: RouteName): string =>
  countFor(name) ? `${label}, ${countText(name)}` : label

/** Most buttons of the bottom bar, « Tout » included. */
const BAR_SIZE = 5
/** Entries of the bottom bar; « Tout » gives the others. */
const barEntries = computed(() =>
  entries.value.length > BAR_SIZE ? entries.value.slice(0, BAR_SIZE - 1) : entries.value,
)
/** Entries that only « Tout » gives. */
const moreEntries = computed(() => entries.value.slice(barEntries.value.length))
/** Whether the current page is one of the entries that only « Tout » gives. */
const currentInMore = computed(() => moreEntries.value.some(({ name }) => currentOf(name, route)))
/** Every entry, for the « Tout » menu of the bottom bar. */
const allEntries = computed<MenuAction[]>(() =>
  entries.value.map(({ name, label, icon }) => ({
    label: labelOf(label, name),
    icon,
    run: () => router.push({ name }),
  })),
)

const creations = useCreateActions()
const palette = useTemplateRef<InstanceType<typeof SearchPalette>>('palette')
/** Whether there is something to search: not while the password is still the provisional one. */
const searches = computed(() => !!session.user && !session.user.must_change_password)

/** Versions of « Récents »: the last two changed, for a commercial. */
const recent = computed(() =>
  session.user?.roles.includes('commercial') ? (home.data.versions?.slice(0, 2) ?? []) : [],
)

const userName = computed(() => session.user?.name ?? session.user?.email ?? '')
const roles = computed(() =>
  (session.user?.roles ?? []).map((role) => ROLE_LABELS[role]).join(', '),
)

/** Name of the account button: it repeats the name and the roles written on it. */
const accountLabel = computed(() => `Mon compte, ${userName.value} ${roles.value}`)

/** Ends the session and goes back to the login page. */
async function logout(): Promise<void> {
  await session.logout()
  await router.push({ name: RouteName.Login })
}

/** Whether the password window opened from the account menu is shown. */
const changingPassword = ref(false)

/** Actions on the own account. */
const accountActions = computed<MenuAction[]>(() => [
  ...(session.user?.must_change_password
    ? []
    : [
        {
          label: 'Changer le mot de passe',
          icon: ArrowLeftRight,
          run: () => (changingPassword.value = true),
        },
      ]),
  { label: 'Se déconnecter', icon: LogOut, run: logout },
])
</script>

<template>
  <a class="skip-link" href="#contenu">Aller au contenu</a>
  <div class="shell" :class="{ 'shell--signed-in': session.user, 'shell--folded': folded }">
    <!-- Two frames, one displayed at a time: the side bar on a computer, the top and bottom bars on a phone. -->
    <header v-if="session.user" class="sidebar">
      <RouterLink :to="{ name: RouteName.Home }" class="brand" aria-label="CViP, accueil">
        <img :src="logoUrl" alt="" width="52" height="31" />
      </RouterLink>
      <button
        v-if="searches"
        type="button"
        class="sidebar__search"
        :title="folded ? 'Rechercher' : 'Rechercher (Ctrl K)'"
        @click="palette?.open($event.currentTarget as HTMLElement)"
      >
        <Search aria-hidden="true" :size="20" />
        <span class="sidebar__label">Rechercher</span>
        <kbd class="sidebar__text" aria-hidden="true">Ctrl K</kbd>
      </button>
      <ActionMenu
        v-if="creations.length"
        label="Créer"
        :actions="creations"
        button-class="sidebar__create"
        :wide="session.can('writeVersions')"
      >
        <Plus aria-hidden="true" :size="20" />
        <span class="sidebar__label">Créer</span>
      </ActionMenu>
      <nav v-if="entries.length" class="sidebar__nav" aria-label="Navigation principale">
        <template v-for="(group, i) in navigation" :key="i">
          <p v-if="group.title" class="sidebar__title sidebar__text">{{ group.title }}</p>
          <RouterLink
            v-for="entry in group.entries"
            :key="entry.name"
            :to="{ name: entry.name }"
            :title="folded ? entry.label : undefined"
            :aria-current="currentOf(entry.name, route)"
          >
            <component :is="entry.icon" aria-hidden="true" :size="20" />
            <span class="sidebar__label">{{ entry.label }}</span>
            <span v-if="countFor(entry.name)" class="visually-hidden">{{
              countText(entry.name)
            }}</span>
            <span
              v-if="countFor(entry.name)"
              class="count"
              :data-count="countFor(entry.name)"
              aria-hidden="true"
            />
          </RouterLink>
        </template>
      </nav>
      <div v-if="recent.length" class="sidebar__recent sidebar__text">
        <p>Récents</p>
        <RouterLink
          v-for="version in recent"
          :key="version.id"
          :to="{ name: RouteName.Version, params: { id: version.id } }"
          :title="version.name"
        >
          <FileText aria-hidden="true" :size="16" />
          <span>{{ version.name }}</span>
        </RouterLink>
      </div>
      <div class="sidebar__foot">
        <ActionMenu :label="accountLabel" :actions="accountActions" button-class="sidebar__user">
          <PersonAvatar :name="userName" size="small" />
          <span class="sidebar__identity sidebar__text">
            <b>{{ userName }}</b>{{ ' ' }}
            <span>{{ roles }}</span>
          </span>
        </ActionMenu>
        <button
          type="button"
          class="sidebar__fold"
          :aria-label="foldLabel"
          :title="foldLabel"
          @click="folded = !folded"
        >
          <component :is="folded ? PanelLeftOpen : PanelLeftClose" aria-hidden="true" :size="18" />
        </button>
      </div>
    </header>
    <header v-if="session.user" class="topbar">
      <RouterLink :to="{ name: RouteName.Home }" class="brand" aria-label="CViP, accueil">
        <img :src="logoUrl" alt="" width="52" height="31" />
      </RouterLink>
      <button
        v-if="searches"
        type="button"
        class="topbar__search"
        aria-label="Rechercher"
        @click="palette?.open($event.currentTarget as HTMLElement)"
      >
        <Search aria-hidden="true" :size="22" />
      </button>
      <ActionMenu label="Mon compte" :actions="accountActions" button-class="topbar__user">
        <PersonAvatar :name="userName" size="small" />
      </ActionMenu>
    </header>
    <main id="contenu" class="shell__content" tabindex="-1">
      <!-- One instance per record: going from one to another of the same page keeps nothing of the first. -->
      <RouterView v-slot="{ Component, route: shown }">
        <component
          :is="Component"
          :key="shown.meta.keepInstance ? '' : String(shown.params.id ?? '')"
        />
      </RouterView>
    </main>
    <nav v-if="entries.length" class="bottombar" aria-label="Navigation principale">
      <RouterLink
        v-for="entry in barEntries"
        :key="entry.name"
        :to="{ name: entry.name }"
        :aria-label="labelOf(entry.label, entry.name)"
        :aria-current="currentOf(entry.name, route)"
        class="bottombar__entry"
      >
        <component :is="entry.icon" aria-hidden="true" :size="20" />
        <span>{{ entry.short ?? entry.label }}</span>
        <span
          v-if="countFor(entry.name)"
          class="count"
          :data-count="countFor(entry.name)"
          aria-hidden="true"
        />
      </RouterLink>
      <ActionMenu
        v-if="moreEntries.length"
        label="Tout le menu"
        :actions="allEntries"
        :button-class="['bottombar__entry', { 'bottombar__entry--current': currentInMore }]"
      >
        <Menu aria-hidden="true" :size="20" />
        <span>Tout</span>
      </ActionMenu>
    </nav>
  </div>
  <PasswordDialog
    v-if="session.user && !session.user.must_change_password"
    :open="changingPassword"
    :required="false"
    @changed="changingPassword = false"
    @close="changingPassword = false"
  />
  <SearchPalette
    v-if="searches"
    ref="palette"
    :pages="entries"
    @password="changingPassword = true"
  />
  <NewVersionHost v-if="session.can('writeVersions')" />
  <ToastMessage />
  <p class="visually-hidden" aria-live="polite">
    <span :key="announcement.id">{{ announcement.text }}</span>
  </p>
</template>

<style scoped lang="scss">
// Below this width the side bar gives way to the top and bottom bars.
$phone: 56.25rem;

.skip-link {
  position: absolute;
  left: 0.5rem;
  top: -4rem;
  padding: 0.5rem 1rem;
  background: var(--color-surface);
  color: var(--color-text);
  border: 2px solid var(--color-primary);
  border-radius: var(--radius-sm);
  z-index: 10;

  &:focus {
    top: 0.5rem;
  }
}

.shell {
  min-height: 100vh;

  &--signed-in {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);

    &.shell--folded {
      grid-template-columns: var(--sidebar-folded-width) minmax(0, 1fr);
    }

    @media (width <= $phone) {
      &,
      &.shell--folded {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto minmax(0, 1fr);
      }

      // Room for the bottom bar, which stays over the page.
      padding-bottom: 4rem;
    }
  }

  &__content {
    min-width: 0;

    // Focused by the skip link only: the whole page needs no frame.
    &:focus {
      outline: none;
    }
  }
}

.brand {
  display: inline-flex;
  align-self: flex-start;
  // The logo starts on the same line as the icons of the menu.
  padding: 0.5rem 0.6875rem 0.75rem;

  img {
    flex: none;
    width: 3.25rem;
    height: auto;
  }
}

.sidebar,
.topbar {
  background: var(--color-nav);
  color: var(--color-on-nav);
  --color-focus: var(--color-on-nav-strong);
}

.sidebar {
  position: sticky;
  top: 0;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  height: 100vh;
  padding: 0.625rem 0.75rem;
  overflow: auto;
  scrollbar-color: var(--color-nav-line) transparent;
  scrollbar-width: thin;

  @media (width <= $phone) {
    display: none;
  }

  // The search, then « Créer », which the menu component draws.
  &__search,
  :deep(.sidebar__create) {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.6875rem;
    width: 100%;
    min-height: 2.625rem;
    padding: 0 0.6875rem;
    border-radius: 0.5625rem;
    font: inherit;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;

    svg {
      flex: none;
    }
  }

  &__search {
    border: 1px solid var(--color-nav-line);
    background: none;
    color: #c9d5ef;

    &:hover {
      background: var(--color-nav-hover);
      color: var(--color-on-nav-strong);
    }

    kbd {
      margin-left: auto;
      color: var(--color-on-nav-muted);
      font: 600 0.75rem var(--font-family);
    }
  }

  :deep(.sidebar__create) {
    margin-top: 0.25rem;
    border: 0;
    background: var(--color-surface);
    color: var(--color-nav);
    font-weight: 800;

    &:hover {
      background: #dfeaff;
    }
  }

  &__recent {
    display: grid;
    // Without it, a long name widens the column past the bar instead of being cut.
    grid-template-columns: minmax(0, 1fr);
    gap: 0.0625rem;
    margin-top: 1rem;

    p {
      margin: 0;
      padding: 0 0.6875rem 0.25rem;
      color: var(--color-on-nav-muted);
      font-size: 0.8125rem;
    }

    a {
      display: flex;
      align-items: center;
      gap: 0.6875rem;
      min-height: 2.125rem;
      padding: 0 0.6875rem;
      border-radius: 0.5625rem;
      color: inherit;
      font-size: 0.875rem;
      font-weight: 500;
      text-decoration: none;

      &:hover {
        background: var(--color-nav-hover);
        color: var(--color-on-nav-strong);
      }

      svg {
        flex: none;
      }

      span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
  }

  &__nav {
    display: grid;
    gap: 0.125rem;
    margin-top: 0.625rem;

    a {
      display: flex;
      align-items: center;
      gap: 0.6875rem;
      min-height: 2.625rem;
      padding: 0 0.6875rem;
      border-radius: 0.5625rem;
      color: inherit;
      font-weight: 600;
      white-space: nowrap;
      text-decoration: none;

      svg {
        flex: none;
      }

      &:hover {
        background: var(--color-nav-hover);
        color: var(--color-on-nav-strong);
      }

      &[aria-current] {
        background: var(--color-nav-active);
        color: var(--color-on-nav-strong);
        font-weight: 700;
      }
    }
  }

  &__title {
    margin: 0;
    padding: 0.875rem 0.6875rem 0.25rem;
    color: var(--color-on-nav-muted);
    font-size: 0.8125rem;
  }

  &__foot {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    margin-top: auto;
    padding-top: 0.875rem;
  }

  &__identity {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;

    > * {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      color: inherit;
      font-weight: 600;
    }

    span {
      color: var(--color-on-nav-muted);
      font-size: 0.8125rem;
    }
  }

  // The button of the account menu belongs to the menu component.
  :deep(.sidebar__user),
  &__fold {
    display: flex;
    align-items: center;
    border: 0;
    border-radius: 0.5625rem;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &:hover {
      background: var(--color-nav-hover);
      color: var(--color-on-nav-strong);
    }
  }

  :deep(.sidebar__user) {
    flex: 1;
    gap: 0.5rem;
    min-width: 0;
    height: 3.125rem;
    padding: 0 0.25rem;
    text-align: left;
  }

  &__fold {
    flex: none;
    justify-content: center;
    width: 2rem;
    height: 2.625rem;
    padding: 0;
  }
}

// Number of things to deal with, on the entry of the menu that leads to them.
.count {
  min-width: 1.375rem;
  margin-left: auto;
  padding: 0 0.375rem;
  border-radius: 0.6875rem;
  background: var(--color-surface);
  color: var(--color-nav);
  font-size: 0.8125rem;
  font-weight: 800;
  line-height: 1.375rem;
  text-align: center;

  // Drawn from an attribute: the number is not part of the visible name of the entry, which is read in full elsewhere.
  &::before {
    content: attr(data-count);
  }

  .shell--folded .sidebar & {
    position: absolute;
    top: 0;
    right: 0;
  }

  // On the white bar of a phone, red stands out.
  .bottombar & {
    position: absolute;
    top: 0.1875rem;
    left: calc(50% + 0.375rem);
    margin: 0;
    background: var(--color-danger);
    color: var(--color-surface);
    font-size: 0.75rem;
  }
}

.shell--folded .sidebar {
  align-items: center;
  padding-inline: 0.625rem;

  .sidebar__text {
    display: none;
  }

  // Hidden from the eye only: the entries keep their accessible name.
  .sidebar__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .brand {
    align-self: center;
    padding-inline: 0;

    img {
      width: 2.75rem;
    }
  }

  .sidebar__nav a,
  .sidebar__search,
  :deep(.sidebar__create) {
    position: relative;
    flex: none;
    justify-content: center;
    width: 2.875rem;
    padding: 0;
  }

  .sidebar__foot {
    flex-direction: column;
  }

  :deep(.sidebar__user) {
    flex: none;
  }
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: none;
  align-items: center;
  justify-content: space-between;
  padding: 0.25rem 0.875rem;

  @media (width <= $phone) {
    display: flex;
  }

  .brand {
    align-self: center;
    padding: 0.375rem 0;
  }

  .brand {
    margin-right: auto;
  }

  &__search,
  :deep(.topbar__user) {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
}

.bottombar {
  position: fixed;
  inset: auto 0 0;
  z-index: 5;
  display: none;
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
  padding-bottom: env(safe-area-inset-bottom);

  @media (width <= $phone) {
    display: flex;
  }

  &__entry,
  :deep(.bottombar__entry) {
    position: relative;
    display: grid;
    flex: 1 1 auto;
    justify-items: center;
    align-content: center;
    gap: 0.0625rem;
    min-width: 0;
    min-height: 3.5rem;
    padding: 0.375rem 0.125rem;
    border: 0;
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;

    > span {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &[aria-current],
    &.bottombar__entry--current {
      color: var(--color-primary);
    }
  }
}

@media print {
  // Without its side bar, the grid would leave the page in a narrow column.
  .shell--signed-in {
    display: block;
    padding-bottom: 0;
  }

  .sidebar,
  .topbar,
  .bottombar {
    display: none;
  }
}
</style>
