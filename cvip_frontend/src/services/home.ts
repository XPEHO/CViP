/** What the home page of each role shows: the things waiting for a decision and the short lists beside them. */
import type { Account, SessionUser, UserRole } from '@/api/auth/auth.api'
import type { ConsultantSummary, MasterCv, OwnedVersion } from '@/api/cv/cv.api'
import type { DeclaredMission, MissionOverview } from '@/api/missions/missions.api'
import type { Certification } from '@/api/referentials/certifications.api'
import type { Sector } from '@/api/referentials/sectors.api'
import type { Skill, SkillToReview } from '@/api/referentials/skills.api'
import type { Settings } from '@/api/settings/settings.api'
import type { AccessRequest, ListedShare, LockedLink } from '@/api/shares/shares.api'
import { formatDate, formatDay, formatMonth, localDate } from '@/utils/date'
import { clientName, missionPairs } from './career'
import { ageLabel, DEFAULT_STALE_DAYS, freshestDate, freshnessText, isStale } from './cv-freshness'
import { byConsultant, ENDING_WEEKS, endOf, freeFrom, isFree, weeksAfter } from './mission-timeline'
import { monthPeriodText } from './period'
import { accountName, fullName, ofName } from './person'
import { openRecipients } from './share-text'
import { skillUsage, suggestedSkills } from './skill-usage'
import { countOf } from './text'

/** What a home page reads, each part apart so that one failing leaves the others. */
export interface HomeData {
  cv?: MasterCv
  settings?: Pick<Settings, 'stale_after_days'>
  requests?: AccessRequest[]
  declared?: DeclaredMission[]
  shares?: ListedShare[]
  overview?: MissionOverview
  versions?: OwnedVersion[]
  consultants?: ConsultantSummary[]
  reviews?: SkillToReview[]
  skills?: Skill[]
  accounts?: Account[]
  locked?: LockedLink[]
  certifications?: Certification[]
  sectors?: Sector[]
}

/** Name of one part of `HomeData`. */
export type HomeSource = keyof HomeData

/** Who the home page is for. */
export type HomeUser = Pick<SessionUser, 'roles' | 'consultant_id'>

/** A name written in a task, and the sheet it stands for. */
export interface SheetLink {
  text: string
  sheet: 'consultant' | 'client' | 'project' | 'version'
  id: string
}

/** A sentence of a task: its words, and the names that open a sheet. */
export type Phrase = (string | SheetLink)[]

/** A name as a sentence writes it: its link, plain words when it has no sheet. */
const sheetLink = (
  sheet: SheetLink['sheet'],
  id: string | null | undefined,
  text: string,
): string | SheetLink => (id ? { text, sheet, id } : text)

/** A sentence written around its links. */
const say = (words: TemplateStringsArray, ...values: (string | SheetLink | Phrase)[]): Phrase =>
  words
    .flatMap((word, index) => [word, ...[values[index] ?? []].flat()])
    .filter((part) => part !== '')

/** Words of a sentence, links included. */
const plain = (phrase: Phrase): string =>
  phrase.map((part) => (typeof part === 'string' ? part : part.text)).join('')

/** Both sentences of a task, as plain words and with their links. */
const sentences = (titleParts: Phrase, detailParts: Phrase) => ({
  title: plain(titleParts),
  detail: plain(detailParts),
  titleParts,
  detailParts,
})

/** « de » or « d’ » and the name. */
const ofSheet = (name: string | SheetLink): Phrase => {
  const text = plain([name])
  return [ofName(text).slice(0, -text.length), name]
}

/** One thing waiting for a decision, with what its answers need. */
export type HomeTask = { id: string } & ReturnType<typeof sentences> &
  (
    | { kind: 'locked' | 'outdated'; versionId: string }
    | { kind: 'describe'; index: number }
    | { kind: 'twin'; index: number }
    | { kind: 'bare' | 'confirm' | 'idle' | 'uncategorised' }
    | { kind: 'request'; request: AccessRequest }
    | { kind: 'declared'; mission: DeclaredMission }
    | { kind: 'closing'; share: ListedShare }
    | { kind: 'ending'; consultantId: string; asManager: boolean }
    | { kind: 'stale'; consultantId: string; name: string }
    | { kind: 'review'; skillId: string }
    | { kind: 'dormant'; accountId: string }
  )

/** Line of a short list beside the tasks, about one consultant. */
export interface ConsultantLine {
  id: string
  name: string
  detail: string
  tag: string
  tone: 'success' | 'warning' | 'neutral'
}

/** Days before the end of a share from which it is announced. */
export const CLOSING_DAYS = 14

/** Most skill names written in one task. */
const NAMES_SHOWN = 3

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Roles whose work a user sees, in the order of their tasks. An administrator also does that of HR and of a
 * commercial, and answers for the accounts first.
 */
export function rolesOf({ roles }: HomeUser): UserRole[] {
  const admin = roles.includes('admin')
  const held: UserRole[] = admin ? [...roles, 'hr', 'commercial'] : roles
  const order: UserRole[] = admin
    ? ['admin', 'consultant', 'hr', 'commercial', 'manager']
    : ['consultant', 'commercial', 'manager', 'hr']
  return order.filter((role) => held.includes(role))
}

/** Parts each role reads for its tasks. */
const TASK_SOURCES: Record<UserRole, HomeSource[]> = {
  consultant: ['cv', 'settings'],
  commercial: ['requests', 'declared', 'shares', 'overview', 'versions'],
  manager: ['overview', 'consultants', 'settings'],
  hr: ['reviews', 'skills', 'accounts'],
  admin: ['locked'],
}

/** Parts each role reads for the lists beside its tasks only. */
const ASIDE_SOURCES: Record<UserRole, HomeSource[]> = {
  consultant: ['shares'],
  commercial: [],
  manager: [],
  hr: ['certifications', 'sectors'],
  admin: [],
}

/** Parts of the roles of a user, each once; an account without a CV has nothing of the consultant. */
const sourcesOf = (user: HomeUser, parts: Record<UserRole, HomeSource[]>): HomeSource[] => [
  ...new Set(
    rolesOf(user)
      .filter((role) => role !== 'consultant' || user.consultant_id !== null)
      .flatMap((role) => parts[role]),
  ),
]

/** What has to be read to know the tasks of a user. */
export const taskSources = (user: HomeUser): HomeSource[] => sourcesOf(user, TASK_SOURCES)

/** What the home page reads besides, for its short lists. */
export const asideSources = (user: HomeUser): HomeSource[] =>
  sourcesOf(user, ASIDE_SOURCES).filter((source) => !taskSources(user).includes(source))

/** Date of `days` calendar days between two local dates. */
const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)

/** Age of a date in a few words: « 7 mois », « 12 jours ». */
const ageOf = (date: string, now: Date): string => ageLabel(date, now).replace(/^Il y a /, '')

/** Tasks of the own CV. */
function consultantTasks({ cv, settings }: HomeData, now: Date): HomeTask[] {
  if (!cv) return []
  const { experiences } = cv.content
  const tasks: HomeTask[] = []
  const pairs = missionPairs(experiences)
  const twice = new Set(pairs.flatMap(({ linked, own }) => [linked, own]))
  experiences.forEach((experience, index) => {
    if (experience.kind !== 'mission' || experience.description.trim() || twice.has(experience))
      return
    const project = experience.mission?.project_name
    const period = monthPeriodText(experience.start_date, experience.end_date)
    const quoted = project ? `« ${project} », ` : ''
    // A mission not saved yet has no identifier: its date and place tell it apart.
    const key = experience.mission?.id ?? [experience.start_date, index].join(':')
    tasks.push({
      id: `describe:${key}`,
      kind: 'describe',
      index,
      ...sentences(
        say`Décrivez votre mission chez ${sheetLink('client', experience.mission?.client_id, clientName(experience))}`,
        say`${quoted}${period}. Elle est déjà dans votre parcours, il manque ce que vous y avez fait.`,
      ),
    })
  })
  for (const { linked, own } of pairs) {
    tasks.push({
      id: `twin:${linked.mission?.id}`,
      kind: 'twin',
      index: experiences.indexOf(own),
      ...sentences(
        say`Votre mission chez ${sheetLink('client', linked.mission?.client_id, clientName(linked))} figure deux fois`,
        ['Une fois ajoutée par vous, une fois saisie par votre commercial.'],
      ),
    })
  }
  const bare = suggestedSkills(cv.content, skillUsage(cv.content, localDate(now))).map(
    ({ name }) => name,
  )
  if (bare.length) {
    const rest = bare.length - NAMES_SHOWN
    const more = rest > 0 ? ` et ${countOf(rest, 'autre', 'autres')}` : ''
    tasks.push({
      id: 'bare',
      kind: 'bare',
      ...sentences(
        say`${bare.slice(0, NAMES_SHOWN).join(', ')}${more} : à ajouter à vos compétences ?`,
        say`Votre parcours en parle, mais les commerciaux ne vous trouvent pas en cherchant ${bare.length > 1 ? 'ces compétences' : 'cette compétence'}.`,
      ),
    })
  }
  const fresh = freshestDate(cv.updated_at, cv.confirmed_at)
  if (isStale(fresh, now, settings?.stale_after_days ?? DEFAULT_STALE_DAYS)) {
    tasks.push({
      id: 'confirm',
      kind: 'confirm',
      ...sentences(say`Votre CV date de ${ageOf(fresh, now)}`, [
        'Relisez-le, puis confirmez qu’il est à jour.',
      ]),
    })
  }
  return tasks
}

/** Consultants on a mission with a known end, the first free first. */
const freedSoonest = (overview: MissionOverview, today: string) =>
  byConsultant(overview)
    .flatMap(({ consultant, missions }) => {
      const free = isFree(missions) ? null : freeFrom(missions, today)
      return free === null ? [] : [{ consultant, missions, free }]
    })
    .toSorted((a, b) => a.free.localeCompare(b.free))

/** Missions whose end comes soon and that nothing follows. */
function endingTasks(
  { overview }: HomeData,
  now: Date,
  asManager: boolean,
): (HomeTask & { kind: 'ending' })[] {
  if (!overview) return []
  const today = localDate(now)
  const limit = weeksAfter(today, ENDING_WEEKS)
  return freedSoonest(overview, today)
    .flatMap(({ consultant, missions, free }) => {
      const last = missions.find((mission) => endOf(mission) === free)
      // A mission to come ending that day is not the one that frees the consultant.
      if (free > limit || !last || last.status === 'upcoming') return []
      return [{ consultant, last, free }]
    })
    .map(({ consultant, last, free }) => ({
      id: `ending:${last.id}`,
      kind: 'ending' as const,
      consultantId: consultant.id,
      asManager,
      ...sentences(
        say`La mission ${ofSheet(sheetLink('consultant', consultant.id, consultant.name))} ${free < today ? 'devait finir' : 'finit'} le ${formatDate(free)}`,
        say`${sheetLink('client', last.client_id, last.client_name)}, ${sheetLink('project', last.project_id, last.project_name)}. ${free < today ? 'Elle n’est pas terminée dans CViP.' : 'Rien n’est prévu ensuite.'}`,
      ),
    }))
}

/** « name » of the version, then whose it is. */
const versionOf = ({ version, consultant }: Pick<ListedShare, 'version' | 'consultant'>): Phrase =>
  say`« ${sheetLink('version', version.id, version.name)} » de ${sheetLink('consultant', consultant.id, fullName(consultant))}`

/** Shares that close soon. */
function closingTasks({ shares }: HomeData, now: Date): HomeTask[] {
  const today = localDate(now)
  return (shares ?? [])
    .flatMap((share) => {
      const days = daysBetween(today, localDate(new Date(share.expires_at)))
      const open = openRecipients([share], now)
      return days <= CLOSING_DAYS && open.length ? [{ share, days, open }] : []
    })
    .toSorted((a, b) => a.share.expires_at.localeCompare(b.share.expires_at))
    .map(({ share, days, open }) => {
      const when = ['aujourd’hui', 'demain'][days] ?? `dans ${days} jours`
      const never = open.filter(({ views }) => views === 0).map(({ name }) => name)
      const verb = never.length > 1 ? 'ne l’ont' : 'ne l’a'
      const unread = never.length ? ` ${never.join(', ')} ${verb} jamais ouvert.` : ''
      const client = share.client
        ? [sheetLink('client', share.client.id, share.client.name), ', ']
        : []
      return {
        id: `closing:${share.id}`,
        kind: 'closing' as const,
        share,
        ...sentences(say`Un accès se ferme ${when}`, say`${client}${versionOf(share)}.${unread}`),
      }
    })
}

/** A past day as a task says it: "aujourd’hui", "hier", "le 18/12/2026". */
function dayOf(instant: string, now: Date): string {
  const day = localDate(new Date(instant))
  return ['aujourd’hui', 'hier'][daysBetween(day, localDate(now))] ?? `le ${formatDate(day)}`
}

/** Tasks of a commercial. */
function commercialTasks(data: HomeData, now: Date): HomeTask[] {
  return [
    ...(data.requests ?? []).map((request) => ({
      id: `request:${request.id}`,
      kind: 'request' as const,
      request,
      ...sentences(
        say`${request.name} demande un accès`,
        say`${request.company}, ${versionOf(request)}, ${dayOf(request.created_at, now)}`,
      ),
    })),
    ...(data.declared ?? []).map((mission) => ({
      id: `declared:${mission.id}`,
      kind: 'declared' as const,
      mission,
      ...sentences(
        say`${sheetLink('consultant', mission.consultant_id, mission.consultant_name)} a ajouté une mission en cours chez ${sheetLink('client', mission.client_id, mission.client_name)}`,
        say`${mission.role}, depuis ${formatMonth(mission.start_on)}. Elle est sur son CV, mais pas dans Missions.`,
      ),
    })),
    ...closingTasks(data, now),
    ...endingTasks(data, now, false),
    ...(data.versions ?? [])
      .filter(({ gaps }) => gaps > 0)
      .map((version) => ({
        id: `outdated:${version.id}`,
        kind: 'outdated' as const,
        versionId: version.id,
        ...sentences(
          say`Le CV ${ofSheet(sheetLink('consultant', version.consultant.id, fullName(version.consultant)))} a changé`,
          say`La version « ${sheetLink('version', version.id, version.name)} » a ${countOf(version.gaps, 'écart', 'écarts')} avec son CV maître.`,
        ),
      })),
  ]
}

/** Names written as a list: « A, B et C ». */
const listed = new Intl.ListFormat('fr')

/** The same list, each name keeping its link. */
const listOf = (names: (string | SheetLink)[]): Phrase => {
  let next = 0
  return listed
    .formatToParts(names.map((name) => plain([name])))
    .map(({ type, value }) => (type === 'element' ? names[next++]! : value))
}

/** Tasks of a manager; their own CV is told by the tasks of the consultant. */
function managerTasks(user: HomeUser, data: HomeData, now: Date): HomeTask[] {
  const { overview, consultants = [], settings } = data
  const tasks: HomeTask[] = []
  const idle = (overview ? byConsultant(overview) : [])
    .filter(({ missions }) => !missions.length)
    .map(({ consultant }) => consultant)
  if (idle.length) {
    const who =
      idle.length > NAMES_SHOWN
        ? [`${idle.length} consultants`]
        : listOf(idle.map(({ id, name }) => sheetLink('consultant', id, name)))
    tasks.push({
      id: 'idle',
      kind: 'idle',
      ...sentences(say`${who} ${idle.length > 1 ? 'sont' : 'est'} sans mission`, [
        'Aucune mission prévue pour l’instant.',
      ]),
    })
  }
  tasks.push(...endingTasks(data, now, true))
  const days = settings?.stale_after_days ?? DEFAULT_STALE_DAYS
  for (const consultant of consultants) {
    const fresh = freshestDate(consultant.cv_updated_at, consultant.cv_confirmed_at)
    if (consultant.id === user.consultant_id || !isStale(fresh, now, days)) continue
    const name = fullName(consultant)
    tasks.push({
      id: `stale:${consultant.id}`,
      kind: 'stale',
      consultantId: consultant.id,
      name,
      ...sentences(
        say`Le CV ${ofSheet(sheetLink('consultant', consultant.id, name))} date de ${ageOf(fresh, now)}`,
        ['CViP n’envoie pas d’e-mail : voyez cela ensemble.'],
      ),
    })
  }
  return tasks
}

/** Tasks of HR: the referentials and the accounts. */
function hrTasks({ reviews, skills = [], accounts = [] }: HomeData, now: Date): HomeTask[] {
  const tasks: HomeTask[] = (reviews ?? []).map((skill) => {
    const category = skills.find(({ id }) => id === skill.id)?.category
    const author = skill.author_name
      ? sheetLink('consultant', skill.author_consultant_id, skill.author_name)
      : 'un consultant'
    const filed = category ? `Classée dans ${category}` : 'Sans catégorie'
    return {
      id: `review:${skill.id}`,
      kind: 'review' as const,
      skillId: skill.id,
      ...sentences(
        say`« ${skill.name} » : compétence créée par ${author}`,
        say`${filed}. Validez-la, ou fusionnez-la si elle existe sous un autre nom.`,
      ),
    }
  })
  // Those awaiting a check have their own task.
  const bare = skills.filter(
    (skill) => skill.active && !skill.merged_into_id && !skill.category_id && !skill.needs_review,
  ).length
  if (bare) {
    tasks.push({
      id: 'uncategorised',
      kind: 'uncategorised',
      ...sentences(
        [countOf(bare, 'compétence sans catégorie', 'compétences sans catégorie')],
        say`Sur les CV, ${bare > 1 ? 'elles tombent' : 'elle tombe'} dans « Autres compétences ».`,
      ),
    })
  }
  for (const account of accounts) {
    const expiry = account.temporary_password_expires_at
    if (!account.manageable || !account.active || !account.must_change_password) continue
    if (!expiry || new Date(expiry) > now) continue
    tasks.push({
      id: `dormant:${account.id}`,
      kind: 'dormant',
      accountId: account.id,
      ...sentences(
        say`Le mot de passe provisoire ${ofSheet(sheetLink('consultant', account.consultant_id, accountName(account)))} a expiré`,
        say`Compte créé le ${formatDay(account.created_at)}. Sans nouveau mot de passe, il reste fermé.`,
      ),
    })
  }
  return tasks
}

/** Day and time of an instant, as said of something recent: « hier à 18:12 ». */
function momentOf(instant: string, now: Date): string {
  const time = new Date(instant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${dayOf(instant, now)} à ${time}`
}

/** Links locked by wrong passwords. */
const adminTasks = ({ locked }: HomeData, now: Date): HomeTask[] =>
  (locked ?? []).map((link) => {
    const version = sheetLink('version', link.version.id, link.version.name)
    const client = link.client ? [', ', sheetLink('client', link.client.id, link.client.name)] : []
    return {
      id: `locked:${link.recipient_id}:${link.locked_at}`,
      kind: 'locked',
      versionId: link.version.id,
      ...sentences(
        say`Le lien ${ofName(link.recipient_name)} a été bloqué 15 minutes`,
        say`Cinq mots de passe faux, ${momentOf(link.locked_at, now)}. « ${version} »${client}.`,
      ),
    }
  })

/** Every task of a user, those of each of their roles one after the other; a task two roles share is told once. */
export function tasksOf(user: HomeUser, data: HomeData, now: Date): HomeTask[] {
  const builders: Record<UserRole, () => HomeTask[]> = {
    consultant: () => (user.consultant_id ? consultantTasks(data, now) : []),
    commercial: () => commercialTasks(data, now),
    manager: () => managerTasks(user, data, now),
    hr: () => hrTasks(data, now),
    admin: () => adminTasks(data, now),
  }
  const found = new Map<string, HomeTask>()
  for (const task of rolesOf(user).flatMap((role) => builders[role]())) {
    if (!found.has(task.id)) found.set(task.id, task)
  }
  return [...found.values()]
}

/** Line of a consultant free on a date, marked when it comes soon. */
const freeLine = (
  { consultant, free }: ReturnType<typeof freedSoonest>[number],
  today: string,
): ConsultantLine => ({
  id: consultant.id,
  name: consultant.name,
  detail: consultant.job_title ?? '',
  tag: free < today ? 'Fin dépassée' : `Libre le ${formatDate(free)}`,
  tone: free <= weeksAfter(today, ENDING_WEEKS) ? 'warning' : 'neutral',
})

/** The next consultants to be free. */
export const nextEndings = (overview: MissionOverview, now: Date, count = 4): ConsultantLine[] => {
  const today = localDate(now)
  return freedSoonest(overview, today)
    .slice(0, count)
    .map((entry) => freeLine(entry, today))
}

/** The first three consultants without a running mission, then the next two to be free. */
export function availableSoon(overview: MissionOverview, now: Date): ConsultantLine[] {
  return [
    ...byConsultant(overview)
      .filter(({ missions }) => isFree(missions))
      .slice(0, 3)
      .map(({ consultant: { id, name, job_title } }) => ({
        id,
        name,
        detail: job_title ?? '',
        tag: 'Disponible',
        tone: 'success' as const,
      })),
    ...nextEndings(overview, now, 2),
  ]
}

/** The CVs changed or confirmed the longest ago. */
export const oldestCvs = (
  consultants: readonly ConsultantSummary[],
  now: Date,
  count = 3,
): { id: string; name: string; detail: string }[] =>
  consultants
    .map((consultant) => ({
      consultant,
      date: freshestDate(consultant.cv_updated_at, consultant.cv_confirmed_at),
    }))
    .toSorted((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(0, count)
    .map(({ consultant }) => ({
      id: consultant.id,
      name: fullName(consultant),
      detail: freshnessText(consultant.cv_updated_at, consultant.cv_confirmed_at, now),
    }))

/** Greeting at the head of the home page: the first name, and the day in full. */
export function greetingOf(name: string | null, now: Date): { title: string; date: string } {
  const first = name?.split(' ')[0]
  const date = now.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return {
    title: first ? `Bonjour ${first}` : 'Bonjour',
    date: date.charAt(0).toUpperCase() + date.slice(1),
  }
}
