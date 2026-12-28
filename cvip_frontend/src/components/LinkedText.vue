<script setup lang="ts">
/** A sentence whose names open their sheet, for who may open it. */
import { RouterLink, useRouter } from 'vue-router'
import { canOpen } from '@/router/home'
import { RouteName } from '@/router/route-name'
import type { Phrase, SheetLink } from '@/services/home'
import { useSessionStore } from '@/stores/session'

defineProps<{ parts: Phrase }>()

/** Page of each kind of sheet. */
const SHEETS: Record<SheetLink['sheet'], RouteName> = {
  consultant: RouteName.ConsultantVersions,
  client: RouteName.Client,
  project: RouteName.Project,
  version: RouteName.Version,
}

const router = useRouter()
const session = useSessionStore()

/** Address of the sheet of a name. */
const addressOf = ({ sheet, id }: SheetLink) => ({ name: SHEETS[sheet], params: { id } })

/** Whether the user can open the sheet of a name. */
const opens = (name: SheetLink): boolean =>
  !!session.user && canOpen(session.user, router.resolve(addressOf(name)).meta.access)
</script>

<template>
  <template v-for="(part, index) in parts" :key="index"
    ><template v-if="typeof part === 'string'">{{ part }}</template
    ><RouterLink v-else-if="opens(part)" class="name-link" :to="addressOf(part)">{{
      part.text
    }}</RouterLink
    ><template v-else>{{ part.text }}</template></template
  >
</template>

<style scoped lang="scss">
.name-link {
  color: inherit;
  text-decoration-color: var(--color-border-input);
  text-underline-offset: 3px;

  &:hover {
    text-decoration-color: currentcolor;
  }
}
</style>
