import { describe, expect, it } from 'vitest'
import type { Account, UserRole } from '@/api/auth/auth.api'
import type { ConsultantSummary, CvContent, CvExperience, MasterCv } from '@/api/cv/cv.api'
import type { CurrentMission, MissionOverview } from '@/api/missions/missions.api'
import type { AccessRequest, ListedShare } from '@/api/shares/shares.api'
import {
  asideSources,
  availableSoon,
  greetingOf,
  nextEndings,
  oldestCvs,
  taskSources,
  tasksOf,
} from './home'
import type { HomeData } from './home'

const NOW = new Date('2026-12-22T10:00:00')

const user = (roles: UserRole[], consultantId: string | null = null) => ({
  roles,
  consultant_id: consultantId,
})

/** Titles of the tasks of a user holding these roles. */
const titles = (roles: UserRole[], data: HomeData, consultantId: string | null = null) =>
  tasksOf(user(roles, consultantId), data, NOW).map(({ title }) => title)

const experience = (values: Partial<CvExperience> = {}): CvExperience => ({
  kind: 'mission',
  company: 'Groupe Beta',
  title: 'Product Owner',
  start_date: '2026-09-01',
  end_date: null,
  description: '',
  skills: [],
  ...values,
})

const content = (values: Partial<CvContent> = {}): CvContent => ({
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Product Owner',
  years_of_experience: 8,
  summary: '',
  ai_expertise: '',
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: [],
  interests: '',
  ...values,
})

const masterCv = (values: Partial<CvContent>, updatedAt = '2026-12-20T08:00:00Z'): MasterCv => ({
  content: content(values),
  updated_at: updatedAt,
  confirmed_at: null,
})

const mission = (values: Partial<CurrentMission>): CurrentMission => ({
  id: 'm1',
  consultant_id: 'ines',
  project_id: 'p1',
  project_name: 'Prévision des ventes',
  client_id: 'c1',
  client_name: 'Enseigne Alpha',
  role: 'Testeuse',
  start_on: '2026-03-01',
  planned_end_on: '2027-01-15',
  actual_end_on: null,
  status: 'ongoing',
  ...values,
})

const overview = (missions: CurrentMission[]): MissionOverview => ({
  consultants: [
    { id: 'ines', name: 'Inès Modèle', job_title: 'Testeuse' },
    { id: 'hugo', name: 'Hugo Démo', job_title: 'Développeur Java' },
  ],
  missions,
})

const share = (values: Partial<ListedShare> = {}): ListedShare => ({
  id: 's1',
  expires_at: '2027-01-03T10:00:00',
  allow_download: false,
  revoked_at: null,
  created_at: '2026-12-01T10:00:00',
  recipients: [
    {
      id: 'r1',
      name: 'Bruno Client',
      email: 'bruno@client.example',
      revoked_at: null,
      views: 0,
      downloads: 0,
      last_viewed_at: null,
    },
  ],
  version: { id: 'v1', name: 'Product Owner paiement', status: 'sent' },
  consultant: { id: 'camille', first_name: 'Camille', last_name: 'Exemple' },
  client: { id: 'c2', name: 'Banque Gamma' },
  ...values,
})

const consultant = (id: string, name: string, updatedAt: string): ConsultantSummary => ({
  id,
  first_name: name.split(' ')[0]!,
  last_name: name.split(' ')[1]!,
  job_title: null,
  years_of_experience: null,
  cv_updated_at: updatedAt,
  cv_confirmed_at: null,
  skills: [],
})

const account = (values: Partial<Account>): Account => ({
  id: 'u2',
  email: 'hugo@example.org',
  name: null,
  first_name: 'Hugo',
  last_name: 'Démo',
  phone: null,
  roles: ['consultant'],
  consultant_id: 'hugo',
  active: true,
  must_change_password: true,
  temporary_password_expires_at: '2026-12-15T10:00:00Z',
  locked_until: null,
  created_at: '2026-12-08T10:00:00Z',
  manageable: true,
  ...values,
})

describe('sources d’un accueil', () => {
  it('ne lit que ce que le rôle demande', () => {
    expect(taskSources(user(['consultant'], 'camille'))).toEqual(['cv', 'settings'])
    expect(taskSources(user(['commercial']))).toEqual([
      'requests',
      'declared',
      'shares',
      'overview',
      'versions',
    ])
    expect(taskSources(user(['manager']))).toEqual(['overview', 'consultants', 'settings'])
    expect(taskSources(user(['hr']))).toEqual(['reviews', 'skills', 'accounts'])
    expect(taskSources(user(['admin']))).toEqual([
      'locked',
      'reviews',
      'skills',
      'accounts',
      'requests',
      'declared',
      'shares',
      'overview',
      'versions',
    ])
  })

  it('cumule les sources de plusieurs rôles sans en lire une deux fois', () => {
    const sources = taskSources(user(['commercial', 'manager']))

    expect(sources).toContain('consultants')
    expect(sources.filter((source) => source === 'overview')).toHaveLength(1)
  })

  it('ajoute ce que seuls les blocs de droite montrent', () => {
    expect(asideSources(user(['consultant'], 'camille'))).toEqual(['shares'])
    expect(asideSources(user(['hr']))).toEqual(['certifications', 'sectors'])
    expect(asideSources(user(['commercial']))).toEqual([])
  })
})

describe('tâches du consultant', () => {
  it.each([
    ['2026-12-22T08:00:00', 'aujourd’hui'],
    ['2026-12-21T23:00:00', 'hier'],
    ['2026-12-18T09:00:00', 'le 18/12/2026'],
  ])('dit quand une demande d’accès est arrivée (%s)', (created, when) => {
    const request = {
      id: 'r1',
      name: 'Dana Demande',
      company: 'Banque Gamma',
      created_at: created,
      version: { id: 'v1', name: 'Product Owner paiement' },
      consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
    } as AccessRequest

    const [task] = tasksOf(user(['commercial']), { requests: [request] }, NOW)

    expect(task!.detail).toBe(
      `Banque Gamma, « Product Owner paiement » de Camille Exemple, ${when}`,
    )
  })

  it('demande de décrire une mission sans réalisations', () => {
    const cv = masterCv({ experiences: [experience()] })

    const [task] = tasksOf(user(['consultant'], 'camille'), { cv }, NOW)

    expect(task).toMatchObject({
      kind: 'describe',
      index: 0,
      title: 'Décrivez votre mission chez Groupe Beta',
      detail:
        '09/2026 – En cours. Elle est déjà dans votre parcours, il manque ce que vous y avez fait.',
    })
  })

  it('tient pour deux tâches deux missions commencées le même jour', () => {
    const cv = {
      content: content({ experiences: [experience(), experience({ company: 'Groupe Alpha' })] }),
      updated_at: '2026-12-20T08:00:00',
      confirmed_at: null,
    } as MasterCv

    expect(titles(['consultant'], { cv }, 'c1')).toEqual([
      'Décrivez votre mission chez Groupe Beta',
      'Décrivez votre mission chez Groupe Alpha',
    ])
  })

  it('propose de réunir une mission présente deux fois, sans la demander à décrire', () => {
    const linked = experience({
      mission: {
        id: 'm1',
        linked: true,
        client_id: 'c1',
        client_name: 'Groupe Beta',
        project_name: 'Fidélité',
        team_context: null,
        owner_name: null,
        kept_apart_from: [],
        twin_id: null,
      },
    })
    const own = experience({
      mission: { ...linked.mission!, id: null, linked: false, twin_id: 'm1' },
    })

    const found = tasksOf(
      user(['consultant'], 'camille'),
      { cv: masterCv({ experiences: [linked, own] }) },
      NOW,
    )

    expect(found.map(({ kind }) => kind)).toEqual(['twin'])
    expect(found[0]!.title).toBe('Votre mission chez Groupe Beta figure deux fois')
  })

  it('signale les compétences citées mais non déclarées, trois noms au plus', () => {
    const cv = masterCv({
      experiences: [
        experience({
          description: 'Fait.',
          skills: ['Kafka', 'SQL', 'Jira', 'Figma', 'Scrum'],
        }),
      ],
      skills: [{ name: 'Scrum', level: 3, years: 2 }],
    })

    expect(titles(['consultant'], { cv }, 'camille')).toEqual([
      'Figma, Jira, Kafka et 1 autre : à ajouter à vos compétences ?',
    ])
  })

  it('demande de confirmer un CV ancien, selon le délai des réglages', () => {
    const cv = masterCv({}, '2026-05-01T08:00:00Z')

    expect(titles(['consultant'], { cv }, 'camille')).toEqual(['Votre CV date de 7 mois'])
    expect(titles(['consultant'], { cv, settings: { stale_after_days: 365 } }, 'camille')).toEqual(
      [],
    )
  })
})

describe('tâches du commercial', () => {
  it('annonce un accès qui se ferme dans les deux semaines, et qui ne l’a pas ouvert', () => {
    const [task] = tasksOf(user(['commercial']), { shares: [share()] }, NOW)

    expect(task).toMatchObject({
      kind: 'closing',
      title: 'Un accès se ferme dans 12 jours',
      detail:
        'Banque Gamma, « Product Owner paiement » de Camille Exemple. Bruno Client ne l’a jamais ouvert.',
    })
  })

  it('laisse de côté un accès lointain, expiré ou retiré', () => {
    const shares = [
      share({ id: 's2', expires_at: '2027-02-01T10:00:00' }),
      share({ id: 's3', expires_at: '2026-12-01T10:00:00' }),
      share({ id: 's4', revoked_at: '2026-12-10T10:00:00' }),
    ]

    expect(titles(['commercial'], { shares })).toEqual([])
  })

  it('annonce la fin d’une mission sans suite dans les huit semaines', () => {
    const data = { overview: overview([mission({})]) }

    const [task] = tasksOf(user(['commercial']), data, NOW)

    expect(task).toMatchObject({
      kind: 'ending',
      consultantId: 'ines',
      title: 'La mission d’Inès Modèle finit le 15/01/2027',
      detail: 'Enseigne Alpha, Prévision des ventes. Rien n’est prévu ensuite.',
    })
  })

  it('ne dit rien d’une fin suivie d’une autre mission, ni d’une fin lointaine', () => {
    const followed = overview([
      mission({}),
      mission({
        id: 'm2',
        start_on: '2027-02-01',
        planned_end_on: null,
        status: 'upcoming',
      }),
    ])
    const far = overview([mission({ planned_end_on: '2027-06-30' })])

    expect(titles(['commercial'], { overview: followed })).toEqual([])
    expect(titles(['commercial'], { overview: far })).toEqual([])
  })

  it('dit qu’une mission dont la fin prévue est passée devait finir', () => {
    const data = { overview: overview([mission({ planned_end_on: '2026-12-01' })]) }

    expect(titles(['commercial'], data)).toEqual([
      'La mission d’Inès Modèle devait finir le 01/12/2026',
    ])
  })

  it('signale les écarts d’une version encore modifiable', () => {
    const version = {
      id: 'v2',
      name: 'Data engineer',
      status: 'draft' as const,
      updated_at: '2026-12-01T10:00:00Z',
      client: null,
      consultant: { id: 'camille', first_name: 'Camille', last_name: 'Exemple' },
      gaps: 2,
    }

    const [task] = tasksOf(
      user(['commercial']),
      { versions: [version, { ...version, id: 'v3', gaps: 0 }] },
      NOW,
    )

    expect(task).toMatchObject({
      kind: 'outdated',
      versionId: 'v2',
      title: 'Le CV de Camille Exemple a changé',
      detail: 'La version « Data engineer » a 2 écarts avec son CV maître.',
    })
  })
})

describe('tâches du manager', () => {
  it('nomme les consultants sans mission et les CV anciens, sauf le sien', () => {
    const data = {
      overview: overview([mission({ planned_end_on: null })]),
      consultants: [
        consultant('hugo', 'Hugo Démo', '2026-01-01T00:00:00Z'),
        consultant('paul', 'Paul Démo', '2026-01-01T00:00:00Z'),
      ],
    }

    expect(titles(['manager'], data, 'paul')).toEqual([
      'Hugo Démo est sans mission',
      'Le CV d’Hugo Démo date de 11 mois',
    ])
  })

  it('ne répète pas une fin de mission déjà montrée au commercial', () => {
    const data = { overview: overview([mission({})]) }

    const found = tasksOf(user(['commercial', 'manager']), data, NOW)

    expect(found.map(({ id }) => id)).toEqual(['ending:m1', 'idle'])
  })
})

describe('tâches des RH et de l’administrateur', () => {
  const skills = [
    {
      id: 'sk1',
      name: 'Kafka',
      kind: 'technical' as const,
      category: null,
      category_id: null,
      needs_review: true,
      active: true,
      merged_into_id: null,
      consultant_count: 1,
    },
    {
      id: 'sk2',
      name: 'Postman',
      kind: 'technical' as const,
      category: null,
      category_id: null,
      needs_review: false,
      active: true,
      merged_into_id: null,
      consultant_count: 4,
    },
  ]

  it('liste les compétences à vérifier, sans catégorie, et les mots de passe expirés', () => {
    const data = {
      reviews: [
        { id: 'sk1', name: 'Kafka', author_name: 'Camille Exemple', author_consultant_id: null },
      ],
      skills,
      accounts: [
        account({}),
        account({ id: 'u3', temporary_password_expires_at: '2026-12-30T10:00:00Z' }),
      ],
    }

    expect(titles(['hr'], data)).toEqual([
      '« Kafka » : compétence créée par Camille Exemple',
      '1 compétence sans catégorie',
      'Le mot de passe provisoire d’Hugo Démo a expiré',
    ])
  })

  it('met les liens bloqués en tête pour l’administrateur', () => {
    const data = {
      locked: [
        {
          recipient_id: 'r1',
          recipient_name: 'Bruno Client',
          client: { id: 'c2', name: 'Banque Gamma' },
          locked_at: '2026-12-21T18:12:00',
          version: { id: 'v1', name: 'Product Owner paiement', status: 'sent' as const },
          consultant: { id: 'camille', first_name: 'Camille', last_name: 'Exemple' },
        },
      ],
      skills,
    }

    const found = tasksOf(user(['admin']), data, NOW)

    expect(found[0]).toMatchObject({
      kind: 'locked',
      versionId: 'v1',
      title: 'Le lien de Bruno Client a été bloqué 15 minutes',
      detail: 'Cinq mots de passe faux, hier à 18:12. « Product Owner paiement », Banque Gamma.',
    })
    expect(found[1]!.kind).toBe('uncategorised')
  })
})

describe('mission ajoutée par un consultant', () => {
  it('dit depuis quand, et qu’elle manque à Missions', () => {
    const declared = [
      {
        id: 'e1',
        consultant_id: 'camille',
        consultant_name: 'Camille Exemple',
        client_id: null,
        client_name: 'Client libre',
        project_name: null,
        role: 'Testeuse',
        start_on: '2026-09-01',
      },
    ]

    expect(tasksOf(user(['commercial']), { declared }, NOW)[0]!.detail).toBe(
      'Testeuse, depuis 09/2026. Elle est sur son CV, mais pas dans Missions.',
    )
  })
})

describe('blocs de droite', () => {
  const data = overview([mission({})])

  it('liste les consultants disponibles puis les prochains libérés', () => {
    expect(availableSoon(data, NOW)).toEqual([
      {
        id: 'hugo',
        name: 'Hugo Démo',
        detail: 'Développeur Java',
        tag: 'Disponible',
        tone: 'success',
      },
      {
        id: 'ines',
        name: 'Inès Modèle',
        detail: 'Testeuse',
        tag: 'Libre le 15/01/2027',
        tone: 'warning',
      },
    ])
    expect(nextEndings(data, NOW).map(({ id }) => id)).toEqual(['ines'])
  })

  it('n’en nomme que trois parmi les disponibles, avant les prochains libérés', () => {
    const free = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: `Libre ${id}`, job_title: null }))
    const many = { ...data, consultants: [...data.consultants, ...free] }

    expect(availableSoon(many, NOW).map(({ id }) => id)).toEqual(['hugo', 'a', 'b', 'ines'])
  })

  it('liste les trois CV les plus anciens', () => {
    const found = oldestCvs(
      [
        consultant('a', 'Ana Démo', '2026-12-01T00:00:00Z'),
        consultant('b', 'Bob Démo', '2026-01-01T00:00:00Z'),
        consultant('c', 'Chloé Démo', '2026-06-01T00:00:00Z'),
        consultant('d', 'Dany Démo', '2026-09-01T00:00:00Z'),
      ],
      NOW,
    )

    expect(found.map(({ name }) => name)).toEqual(['Bob Démo', 'Chloé Démo', 'Dany Démo'])
    expect(found[0]!.detail).toBe('Mis à jour il y a 11 mois')
  })

  it('dit « aujourd’hui » d’un CV changé le jour même', () => {
    const [found] = oldestCvs([consultant('a', 'Ana Démo', '2026-12-22T08:00:00')], NOW)

    expect(found!.detail).toBe('Mis à jour aujourd’hui')
  })

  it('salue par le prénom et dit la date', () => {
    expect(greetingOf('Camille Exemple', NOW)).toEqual({
      title: 'Bonjour Camille',
      date: 'Mardi 22 décembre 2026',
    })
    expect(greetingOf(null, NOW).title).toBe('Bonjour')
  })
})

describe('noms d’une tâche', () => {
  /** Names a task links, as « sheet:id:name ». */
  const names = (roles: UserRole[], data: HomeData, consultantId: string | null = null) =>
    tasksOf(user(roles, consultantId), data, NOW).map((task) =>
      [...task.titleParts, ...task.detailParts].flatMap((part) =>
        typeof part === 'string' ? [] : [`${part.sheet}:${part.id}:${part.text}`],
      ),
    )
  const version = { id: 'v1', name: 'Product Owner paiement', status: 'sent' as const }
  const camille = { id: 'camille', first_name: 'Camille', last_name: 'Exemple' }

  it('nomme la version et le consultant d’une demande, pas l’inconnu qui la fait', () => {
    const request = {
      id: 'r1',
      name: 'Dana Demande',
      company: 'Banque Gamma',
      created_at: '2026-12-21T09:00:00',
      version,
      consultant: camille,
    } as AccessRequest

    expect(names(['commercial'], { requests: [request] })).toEqual([
      ['version:v1:Product Owner paiement', 'consultant:camille:Camille Exemple'],
    ])
  })

  it('nomme le client, la version et le consultant d’un accès qui se ferme', () => {
    expect(names(['commercial'], { shares: [share()] })).toEqual([
      [
        'client:c2:Banque Gamma',
        'version:v1:Product Owner paiement',
        'consultant:camille:Camille Exemple',
      ],
    ])
  })

  it('garde à chaque nom sa fiche quand une version porte le nom de son client', () => {
    const shares = [share({ version: { id: 'v1', name: 'Banque Gamma', status: 'sent' } })]

    expect(names(['commercial'], { shares })).toEqual([
      ['client:c2:Banque Gamma', 'version:v1:Banque Gamma', 'consultant:camille:Camille Exemple'],
    ])
  })

  it('écrit la même phrase avec ou sans ses liens', () => {
    const tasks = tasksOf(user(['manager']), { overview: overview([]), consultants: [] }, NOW)

    expect(tasks[0]!.title).toBe('Inès Modèle et Hugo Démo sont sans mission')
    expect(
      tasks[0]!.titleParts.map((part) => (typeof part === 'string' ? part : part.text)).join(''),
    ).toBe(tasks[0]!.title)
  })

  it('nomme le consultant, le client et le projet d’une fin de mission', () => {
    expect(names(['commercial'], { overview: overview([mission({})]) })).toEqual([
      [
        'consultant:ines:Inès Modèle',
        'client:c1:Enseigne Alpha',
        'project:p1:Prévision des ventes',
      ],
    ])
  })

  it('nomme le consultant d’une mission ajoutée, et son client s’il est connu', () => {
    const declared = {
      id: 'd1',
      consultant_id: 'ines',
      consultant_name: 'Inès Modèle',
      client_id: null,
      client_name: 'Atelier Delta',
      project_name: null,
      role: 'Testeuse',
      start_on: '2026-11-01',
    }

    expect(names(['commercial'], { declared: [declared] })).toEqual([
      ['consultant:ines:Inès Modèle'],
    ])
    expect(names(['commercial'], { declared: [{ ...declared, client_id: 'c9' }] })).toEqual([
      ['consultant:ines:Inès Modèle', 'client:c9:Atelier Delta'],
    ])
  })

  it('nomme chaque consultant sans mission', () => {
    expect(names(['manager'], { overview: overview([]), consultants: [] })).toEqual([
      ['consultant:ines:Inès Modèle', 'consultant:hugo:Hugo Démo'],
    ])
  })

  it('nomme l’auteur d’une compétence et le compte fermé qui ont une fiche', () => {
    const reviews = [
      { id: 'k1', name: 'Zig', author_name: 'Camille Exemple', author_consultant_id: 'camille' },
      { id: 'k2', name: 'Nim', author_name: 'Dana Compte', author_consultant_id: null },
    ]

    expect(names(['hr'], { reviews, accounts: [account({})] })).toEqual([
      ['consultant:camille:Camille Exemple'],
      [],
      ['consultant:hugo:Hugo Démo'],
    ])
  })

  it('nomme la version et le client d’un lien bloqué, pas son destinataire', () => {
    const locked = [
      {
        recipient_id: 'r1',
        recipient_name: 'Bruno Client',
        client: { id: 'c2', name: 'Banque Gamma' },
        locked_at: '2026-12-21T18:12:00',
        version,
        consultant: camille,
      },
    ]

    const [task] = tasksOf(user(['admin']), { locked }, NOW)

    expect(task!.detail).toContain('« Product Owner paiement », Banque Gamma.')
    expect(names(['admin'], { locked })).toEqual([
      ['version:v1:Product Owner paiement', 'client:c2:Banque Gamma'],
    ])
  })
})
