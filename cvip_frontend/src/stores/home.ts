/** Store of the home page and of its counter: what each role reads, and the tasks put aside until tomorrow. */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { listAccounts } from '@/api/auth/auth.api'
import { getMasterCv, listConsultants, listCurrentVersions } from '@/api/cv/cv.api'
import { getMissionOverview } from '@/api/missions/missions.api'
import { certificationsAdmin } from '@/api/referentials/certifications.api'
import { sectorsAdmin } from '@/api/referentials/sectors.api'
import { skillsAdmin } from '@/api/referentials/skills.api'
import { getSettings } from '@/api/settings/settings.api'
import { listAllShares, listLockedLinks } from '@/api/shares/shares.api'
import { asideSources, taskSources, tasksOf } from '@/services/home'
import type { HomeData, HomeSource } from '@/services/home'
import { snooze, snoozedTasks, unsnooze } from '@/services/snooze'
import { localDate } from '@/utils/date'
import { useAccessRequestsStore } from './access-requests'
import { useDeclaredMissionsStore } from './declared-missions'
import { useSessionStore } from './session'
import { useSkillReviewsStore } from './skill-reviews'

/** How long the counter of the menu is trusted before being read again on another page. */
const FRESH_MS = 30_000

/** What the home page and its counter read for the signed-in user. */
export const useHomeStore = defineStore('home', () => {
  const session = useSessionStore()
  // The three lists that have their own page are read through their store: a task dealt with there leaves here.
  const lists = {
    requests: useAccessRequestsStore(),
    declared: useDeclaredMissionsStore(),
    reviews: useSkillReviewsStore(),
  }

  const read: Record<Exclude<HomeSource, keyof typeof lists>, () => Promise<unknown>> = {
    cv: () => getMasterCv(session.user!.consultant_id!),
    settings: getSettings,
    shares: () => listAllShares({}),
    overview: getMissionOverview,
    versions: listCurrentVersions,
    consultants: () => listConsultants(),
    skills: skillsAdmin.list,
    accounts: listAccounts,
    locked: listLockedLinks,
    certifications: certificationsAdmin.list,
    sectors: sectorsAdmin.list,
  }

  const values = shallowRef<HomeData>({})
  /** Parts answered at least once, and those whose latest reading failed. */
  const answered = ref(new Set<HomeSource>())
  const failed = ref(new Set<HomeSource>())
  /** Number of the latest reading of each part: a slower answer to an earlier one is dropped. */
  let latest: Partial<Record<HomeSource, number>> = {}
  let readings = 0
  let readAt = 0
  const aside = ref(new Set<string>())

  /** Reads one part; its failure is noted, the others go on. */
  async function fetch(source: HomeSource): Promise<void> {
    const ticket = ++readings
    latest[source] = ticket
    try {
      if (source === 'requests' || source === 'declared' || source === 'reviews') {
        await lists[source].load()
      } else {
        const value = await read[source]()
        if (latest[source] === ticket) values.value = { ...values.value, [source]: value }
      }
      if (latest[source] !== ticket) return
      answered.value.add(source)
      failed.value.delete(source)
    } catch {
      if (latest[source] === ticket) failed.value.add(source)
    }
  }

  /** Forgets everything, when the user leaves. */
  function clear(): void {
    values.value = {}
    answered.value = new Set()
    failed.value = new Set()
    latest = {}
    readAt = 0
    aside.value = new Set()
    for (const list of Object.values(lists)) list.clear()
  }

  /**
   * Reads the tasks; on the home page (`full`), also the lists beside them, and even if just read.
   * `except` is the list the page on screen reads itself.
   */
  async function load({ full = false, except = undefined as HomeSource | undefined } = {}) {
    const user = session.user
    if (!user || user.must_change_password) return clear()
    aside.value = snoozedTasks(user.id, localDate(new Date()))
    if (!full && Date.now() - readAt < FRESH_MS) return
    readAt = Date.now()
    const sources = [...taskSources(user), ...(full ? asideSources(user) : [])].filter(
      (source) => source !== except,
    )
    await Promise.all(sources.map(fetch))
  }

  const data = computed<HomeData>(() => ({
    ...values.value,
    requests: lists.requests.items,
    declared: lists.declared.items,
    reviews: lists.reviews.items,
  }))

  const tasks = computed(() =>
    session.user
      ? tasksOf(session.user, data.value, new Date()).filter(({ id }) => !aside.value.has(id))
      : [],
  )

  /** Whether every part of the tasks has answered: before that, « nothing to do » cannot be said. */
  const complete = computed(
    () => !!session.user && taskSources(session.user).every((s) => answered.value.has(s)),
  )

  /** Puts a task aside until tomorrow, or brings it back. */
  function setAside(id: string, put: boolean): void {
    const userId = session.user?.id
    if (!userId) return
    const today = localDate(new Date())
    if (put) snooze(userId, id, today)
    else unsnooze(userId, id, today)
    aside.value = snoozedTasks(userId, today)
  }

  return { data, failed, tasks, complete, load, fetch, clear, setAside }
})
