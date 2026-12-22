<script setup lang="ts">
/** Shared layout: skip link, sidebar with the navigation of the role once signed in, and content area where the current view is displayed. */
import { computed } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import { ROLE_LABELS } from '@/api/auth/auth.api'
import BrandMark from '@/components/BrandMark.vue'
import { canOpen } from '@/router/home'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()

/** Entries of the main navigation, in order; each is shown to the users who may open its screen. */
const NAVIGATION: { name: RouteName; label: string }[] = [
  { name: RouteName.MyCv, label: 'Mon CV' },
  { name: RouteName.MySkills, label: 'Mes compétences' },
  { name: RouteName.MyTraining, label: 'Formations & certifications' },
  { name: RouteName.MyMissions, label: 'Mes missions' },
  { name: RouteName.Consultants, label: 'Consultants' },
  { name: RouteName.Clients, label: 'Clients' },
  { name: RouteName.Projects, label: 'Projets' },
  { name: RouteName.Accounts, label: 'Comptes' },
  { name: RouteName.Referentials, label: 'Référentiels' },
  { name: RouteName.ChangePassword, label: 'Mot de passe' },
]

/** Navigation of the signed-in user, read from the access rules of the routes. */
const navigation = computed(() =>
  NAVIGATION.filter(
    ({ name }) => session.user && canOpen(session.user, router.resolve({ name }).meta.access),
  ),
)

const initials = computed(() =>
  (session.user?.email ?? '')
    .replaceAll(/[^a-z]/gi, '')
    .slice(0, 2)
    .toUpperCase(),
)

/** Ends the session and goes back to the login page. */
async function logout(): Promise<void> {
  await session.logout()
  await router.push({ name: RouteName.Login })
}
</script>

<template>
  <a class="skip-link" href="#contenu">Aller au contenu</a>
  <div class="shell" :class="{ 'shell--signed-in': session.user }">
    <header v-if="session.user" class="sidebar">
      <RouterLink :to="{ name: RouteName.Home }" class="sidebar__brand">
        <BrandMark />
      </RouterLink>
      <nav
        v-if="!session.user.must_change_password"
        class="sidebar__nav"
        aria-label="Navigation principale"
      >
        <RouterLink v-for="entry in navigation" :key="entry.name" :to="{ name: entry.name }">
          {{ entry.label }}
        </RouterLink>
      </nav>
      <div class="sidebar__user">
        <span class="sidebar__avatar" aria-hidden="true">{{ initials }}</span>
        <span class="sidebar__identity">
          <b>{{ session.user.email }}</b>
          <span>Rôles : {{ session.user.roles.map((role) => ROLE_LABELS[role]).join(', ') }}</span>
        </span>
      </div>
      <button type="button" class="btn btn--small" @click="logout">Se déconnecter</button>
    </header>
    <main id="contenu" class="shell__content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped lang="scss">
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

    @media (width <= 48rem) {
      grid-template-columns: 1fr;
    }
  }

  &__content {
    min-width: 0;
  }
}

.sidebar {
  position: sticky;
  top: 0;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  height: 100vh;
  padding: 1.25rem 0.875rem;
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);

  @media (width <= 48rem) {
    position: static;
    height: auto;
    border-right: none;
    border-bottom: 1px solid var(--color-border);
  }

  &__brand {
    padding: 0 0.5rem;
    text-decoration: none;
  }

  &__nav {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;

    a {
      padding: 0.5rem 0.75rem;
      border-radius: var(--radius-sm);
      color: var(--color-text-soft);
      font-weight: 600;
      text-decoration: none;

      &:hover {
        background: var(--color-background);
        color: var(--color-text);
      }

      &.router-link-active {
        background: var(--color-primary-soft);
        color: var(--color-primary);
      }
    }
  }

  &__user {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin-top: auto;
    padding: 0.625rem;
    border-radius: var(--radius-md);
    background: var(--color-background);

    @media (width <= 48rem) {
      margin-top: 0;
    }
  }

  &__avatar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-size: 0.6875rem;
    font-weight: 800;
  }

  &__identity {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;

    b {
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 0.8125rem;
    }

    span {
      font-size: 0.75rem;
      color: var(--color-muted);
    }
  }
}
</style>
