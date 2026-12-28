<script setup lang="ts">
/** Short lists beside the tasks of the home page, those of each role of the user; it calls nothing. */
import { computed, useId } from 'vue'
import { RouterLink } from 'vue-router'
import { Eye } from '@lucide/vue'
import type { RouteLocationRaw } from 'vue-router'
import { ROLE_LABELS } from '@/api/auth/auth.api'
import type { ReferentialItem } from '@/api/referentials/referential.api'
import VersionStatusBadge from '@/components/VersionStatusBadge.vue'
import { RouteName } from '@/router/route-name'
import { availableSoon, nextEndings, oldestCvs, rolesOf } from '@/services/home'
import type { ConsultantLine, HomeData, HomeSource, HomeUser } from '@/services/home'
import { completionOf } from '@/services/cv-completion'
import { freshnessText } from '@/services/cv-freshness'
import { accountName, fullName } from '@/services/person'
import { canonicalItems } from '@/services/referential-admin'
import { shareState } from '@/services/share-state'
import { countOf } from '@/services/text'
import { formatDay, localDate } from '@/utils/date'

const props = defineProps<{
  user: HomeUser
  data: HomeData
  /** Parts that could not be read. */
  failed: ReadonlySet<HomeSource>
}>()

/** Line of a box, which leads to what it names. */
interface Row {
  key: string
  title: string
  detail: string
  to: RouteLocationRaw
  tag?: { text: string; tone?: ConsultantLine['tone'] }
  /** Version whose status is the tag. */
  status?: NonNullable<HomeData['versions']>[number]['status']
}

/** Box of the column; `rows` is `null` while what it lists is not read. */
interface Box {
  key: string
  title: string
  rows: Row[] | null
  needs: HomeSource[]
  none: string
  /** Link beside the title. */
  all?: RouteLocationRaw
}

const id = useId()
const now = new Date()

/** Number of accounts shown. */
const ACCOUNTS_SHOWN = 3

/** Link to the page of a consultant. */
const consultantAt = (consultant: string): RouteLocationRaw => ({
  name: RouteName.ConsultantVersions,
  params: { id: consultant },
})

/** Line of a consultant, with when they are free. */
const lineOf = ({ id: key, name, detail, tag, tone }: ConsultantLine): Row => ({
  key,
  title: name,
  detail,
  to: consultantAt(key),
  tag: { text: tag, tone },
})

/** Whether the user sees the work of a role. */
const has = (role: HomeUser['roles'][number]): boolean => rolesOf(props.user).includes(role)
const sells = computed(() => has('commercial'))

const ownCv = computed(() => (props.user.consultant_id === null ? null : (props.data.cv ?? null)))
/** Age of the own CV, and the parts left to fill. */
const own = computed(() => {
  const cv = ownCv.value
  if (!cv) return null
  return {
    date: freshnessText(cv.updated_at, cv.confirmed_at, now),
    left: completionOf(cv.content, localDate(now)).filter(({ todo }) => todo),
  }
})

/** Boxes of each role, in the order of the tasks. */
const boxes = computed<Box[]>(() => {
  const { data } = props
  const found: Box[] = []
  if (props.user.consultant_id !== null && has('consultant')) {
    found.push({
      key: 'shares',
      title: 'Qui l’a reçu',
      needs: ['shares'],
      none: 'Personne en ce moment.',
      rows:
        data.shares
          ?.filter(
            (share) =>
              share.consultant.id === props.user.consultant_id &&
              shareState(share, now) === 'active',
          )
          .map((share) => ({
            key: share.id,
            title: share.client?.name ?? share.recipients.map(({ name }) => name).join(', '),
            detail: `« ${share.version.name} », jusqu’au ${formatDay(share.expires_at)}`,
            to: { name: RouteName.MyShares },
          })) ?? null,
    })
  }
  if (sells.value) {
    found.push(
      {
        key: 'versions',
        title: 'Reprendre une version',
        needs: ['versions'],
        none: 'Aucune version en cours.',
        // No page lists the versions of everyone: each consultant has theirs.
        all: { name: RouteName.Consultants },
        rows:
          data.versions
            ?.filter(({ status }) => status === 'draft' || status === 'ready')
            .slice(0, 5)
            .map((version) => ({
              key: version.id,
              title: version.name,
              detail: version.client
                ? `${fullName(version.consultant)}, pour ${version.client.name}`
                : fullName(version.consultant),
              to: { name: RouteName.Version, params: { id: version.id } },
              status: version.status,
            })) ?? null,
      },
      {
        key: 'free',
        title: 'Disponibles ou bientôt libres',
        needs: ['overview'],
        none: 'Personne pour l’instant.',
        // Only a few are named: the others are on the page of the missions.
        all: { name: RouteName.Missions },
        rows: data.overview ? availableSoon(data.overview, now).map(lineOf) : null,
      },
    )
  }
  if (has('manager')) {
    // The box of the commercial already lists who comes free.
    if (!sells.value) {
      found.push({
        key: 'endings',
        title: 'Prochaines fins de mission',
        needs: ['overview'],
        none: 'Aucune fin de mission connue.',
        rows: data.overview ? nextEndings(data.overview, now).map(lineOf) : null,
      })
    }
    found.push({
      key: 'oldest',
      title: 'CV les plus anciens',
      needs: ['consultants'],
      none: 'Aucun consultant.',
      rows: data.consultants
        ? oldestCvs(data.consultants, now).map(({ id: key, name, detail }) => ({
            key,
            title: name,
            detail,
            to: consultantAt(key),
          }))
        : null,
    })
  }
  if (has('hr')) {
    found.push(
      {
        key: 'accounts',
        title: 'Comptes',
        needs: ['accounts'],
        none: 'Aucun compte.',
        all: { name: RouteName.Accounts },
        rows:
          data.accounts
            ?.filter(({ manageable }) => manageable)
            .slice(0, ACCOUNTS_SHOWN)
            .map((account) => ({
              key: account.id,
              title: accountName(account),
              detail: account.roles.map((role) => ROLE_LABELS[role]).join(', '),
              to: { name: RouteName.Accounts, query: { faire: 'ouvrir', cible: account.id } },
              tag: account.active
                ? { text: 'Actif', tone: 'success' as const }
                : { text: 'Désactivé' },
            })) ?? null,
      },
      {
        key: 'referentials',
        title: 'Référentiels',
        needs: ['skills', 'certifications', 'sectors'],
        none: 'Aucun référentiel.',
        rows: (
          [
            ['Compétences', RouteName.SkillsReferential, data.skills],
            ['Certifications', RouteName.CertificationsReferential, data.certifications],
            ['Secteurs', RouteName.SectorsReferential, data.sectors],
          ] as const
        ).flatMap(([title, name, items]) =>
          items
            ? [
                {
                  key: title,
                  title,
                  detail: countOf(
                    canonicalItems<ReferentialItem>(items).length,
                    'élément',
                    'éléments',
                  ),
                  to: { name },
                },
              ]
            : [],
        ),
      },
    )
  }
  return found
})

/** What a box says under its lines, or in their place: nothing when they are all there. */
function noteOf({ rows, needs, none }: Box): string {
  if (needs.some((source) => props.failed.has(source))) return 'Chargement impossible.'
  if (rows === null) return 'Chargement…'
  return rows.length ? '' : none
}

/** Class of the tag of a row. */
const TONES: Record<ConsultantLine['tone'], string> = {
  success: 'badge--success',
  warning: 'badge--warning',
  neutral: '',
}
</script>

<template>
  <section v-if="own" class="card mine" :aria-labelledby="`${id}-mine`">
    <h2 :id="`${id}-mine`">Mon CV</h2>
    <p>{{ own.date }}</p>
    <ul v-if="own.left.length">
      <li v-for="part in own.left" :key="part.label">
        <RouterLink :to="{ name: part.route, hash: part.hash }">{{ part.label }}</RouterLink>
        : {{ part.todo }}
      </li>
    </ul>
    <p v-else>Toutes les rubriques sont remplies.</p>
    <RouterLink class="btn" :to="{ name: RouteName.MyCv }">
      <Eye aria-hidden="true" :size="16" />Voir mon CV
    </RouterLink>
  </section>
  <section
    v-for="box in boxes"
    :key="box.key"
    class="card box"
    :aria-labelledby="`${id}-${box.key}`"
  >
    <div class="box__head">
      <h2 :id="`${id}-${box.key}`">{{ box.title }}</h2>
      <RouterLink v-if="box.all" class="btn btn--quiet" :to="box.all">
        <Eye aria-hidden="true" :size="16" />Voir tous
      </RouterLink>
    </div>
    <ul v-if="box.rows?.length">
      <li v-for="row in box.rows" :key="row.key">
        <RouterLink class="box__row" :to="row.to">
          <span class="box__text">
            <b>{{ row.title }}</b>
            <small>{{ row.detail }}</small>
          </span>
          <VersionStatusBadge v-if="row.status" :status="row.status" />
          <span v-if="row.tag" :class="['badge', row.tag.tone && TONES[row.tag.tone]]">{{
            row.tag.text
          }}</span>
        </RouterLink>
      </li>
    </ul>
    <p v-if="noteOf(box)" class="empty">{{ noteOf(box) }}</p>
  </section>
</template>

<style scoped lang="scss">
.card {
  margin: 0;
}

.mine {
  display: grid;
  gap: 0.75rem;

  h2,
  p,
  ul {
    margin: 0;
  }

  h2 {
    font-size: 1.125rem;
  }

  ul {
    padding-left: 1.125rem;
  }
}

.box {
  padding: 0;
  overflow: clip;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.875rem 1rem 0.5rem;

    h2 {
      margin: 0;
      font-size: 1.125rem;
    }

    .btn {
      flex: none;
    }
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li + li {
    border-top: 1px solid var(--color-border-soft);
  }

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
    color: var(--color-text);
    text-decoration: none;

    &:hover {
      background: var(--color-primary-faint);
      color: var(--color-text);
    }

    .badge {
      flex: none;
    }
  }

  &__text {
    display: grid;
    min-width: 0;
    overflow-wrap: anywhere;

    small {
      color: var(--color-muted);
      font-size: 0.875rem;
    }
  }
}
</style>
