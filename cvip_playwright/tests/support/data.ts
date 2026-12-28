// Fictional data for UI tests (no real consultant: the repository is public).
// The rights come from the backend's access table itself: a change there reaches the mocked sessions.
import type { UserRole } from '../../../cvip_backend/src/entities/roles.ts'
import { capabilitiesOf } from '../../../cvip_backend/src/services/permissions.ts'
import type { Capability } from '../../../cvip_backend/src/services/permissions.ts'

/** Role of a user of the application. */
export type TestRole = UserRole

/** Right given by the roles, as computed by the API. */
export type TestCapability = Capability

/** Signed-in user as returned by the API. */
export interface TestUser {
  id: string
  email: string
  name: string | null
  roles: TestRole[]
  consultant_id: string | null
  must_change_password: boolean
  capabilities: TestCapability[]
}

/** Builds a user of the given role, with the rights of its roles. */
export function user(role: TestRole, overrides: Partial<TestUser> = {}): TestUser {
  const roles = overrides.roles ?? [role]
  return {
    id: `u-${role}`,
    email: `${role}@example.org`,
    name: 'Dominique Fictif',
    roles,
    consultant_id: roles.includes('consultant') ? 'c1' : null,
    must_change_password: false,
    capabilities: capabilitiesOf({ roles }),
    ...overrides,
  }
}

/** ISO date `days` days from now (negative: in the past). */
export function inDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

/** Content of a master CV of a fictional consultant. */
export function cvContent() {
  return {
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: 'Product Owner',
    years_of_experience: 12,
    summary: 'Résumé fictif du profil.',
    ai_expertise: 'Rédaction de user stories assistée par IA.',
    skills: [
      { name: 'Scrum', category: 'Agilité', level: 4, years: 5 },
      { name: 'Kafka', category: 'Data', level: 3, years: 2 },
    ],
    languages: [{ code: 'fr', level: 'C2' as const }],
    education: [{ degree: 'Master fictif', school: 'Université fictive', year: 2014 }],
    certifications: [],
    experiences: [
      {
        kind: 'mission' as const,
        company: 'Client A',
        title: 'Product Owner',
        start_date: '2024-03-01',
        end_date: null,
        description: 'Pilotage du backlog.',
        skills: ['Jira'],
      },
    ],
    sectors: ['Distribution'],
    interests: 'Trail',
  }
}

/** Commercial version of the fictional CV. */
export function version(overrides: Record<string, unknown> = {}) {
  return {
    id: 'v1',
    consultant_id: 'c1',
    client: null,
    name: 'AO fictif — Client exemple',
    status: 'sent',
    content: cvContent(),
    layout: {
      order: [
        'summary',
        'skills',
        'aiExpertise',
        'experience',
        'education',
        'languages',
        'sectors',
      ],
      hidden: [],
      featured_categories: [],
      anonymized: false,
    },
    outdated: false,
    consultant_active: true,
    updated_at: inDays(0),
    ...overrides,
  }
}

/** Share of a version as listed for the sales team: open, one recipient who read the CV three times. */
export function share(overrides: Record<string, unknown> = {}) {
  return {
    id: 's1',
    expires_at: inDays(20),
    allow_download: true,
    revoked_at: null,
    created_at: inDays(-10),
    recipients: [
      {
        id: 'r1',
        name: 'Alex Lecteur',
        email: 'alex@client.example',
        revoked_at: null,
        views: 3,
        downloads: 1,
        last_viewed_at: inDays(-1),
      },
    ],
    version: { id: 'v1', name: 'AO fictif — Client exemple', status: 'sent' },
    client: { id: 'cl1', name: 'Enseigne Alpha' },
    consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
    ...overrides,
  }
}

/** Access asked for by a colleague of the recipient of `share()`. */
export function accessRequest(overrides: Record<string, unknown> = {}) {
  return {
    id: 'q1',
    name: 'Dana Demande',
    email: 'dana@client.example',
    company: 'Enseigne Alpha',
    created_at: inDays(-1),
    asked_from: 'Alex Lecteur',
    shared_by: 'Dominique Fictif',
    share: { id: 's1', expires_at: inDays(20), ended: false },
    version: { id: 'v1', name: 'AO fictif — Client exemple', status: 'sent' },
    consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
    ...overrides,
  }
}

/** Account as listed for HR. */
export function account(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    email: 'collaborateur@example.org',
    name: null,
    first_name: null,
    last_name: null,
    phone: null,
    roles: ['consultant'],
    consultant_id: null,
    active: true,
    must_change_password: false,
    temporary_password_expires_at: null,
    locked_until: null,
    created_at: inDays(-30),
    manageable: true,
    ...overrides,
  }
}

/** Item of a mergeable referential, active and canonical by default. */
export function referentialItem(overrides: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    active: true,
    merged_into_id: null,
    created_at: '2027-01-01T00:00:00Z',
    updated_at: '2027-01-01T00:00:00Z',
    ...overrides,
  }
}

/** Skill of the referential. */
export const skill = (overrides: Record<string, unknown> = {}) =>
  referentialItem({
    name: 'React',
    kind: 'technical',
    category_id: 'k1',
    category: 'Front-end',
    needs_review: false,
    consultant_count: 2,
    ...overrides,
  })

/** Certification of the referential. */
export const certification = (overrides: Record<string, unknown> = {}) =>
  referentialItem({
    name: 'AWS Solutions Architect',
    organization: 'AWS',
    consultant_count: 1,
    ...overrides,
  })

/** Business sector of the referential. */
export const sector = (overrides: Record<string, unknown> = {}) =>
  referentialItem({ name_fr: 'Énergie', name_en: 'Energy', consultant_count: 0, ...overrides })

/** Scale of the skill levels, ranks 1 to 5 as on the CVs. */
export const SKILL_LEVELS = [
  ['Notions', 'Basic knowledge'],
  ['Débutant', 'Beginner'],
  ['Intermédiaire', 'Intermediate'],
  ['Confirmé', 'Advanced'],
  ['Expert', 'Expert'],
].map(([label_fr, label_en], i) => ({
  id: `l${i + 1}`,
  label_fr,
  label_en,
  rank: i + 1,
  active: true,
}))

/** Section of the placeholder CV, titled as the renderer titles its own. */
const previewSection = (id: string, title: string): string =>
  `<section class="cv-section" data-section="${id}" aria-labelledby="s-${id}"><h2 id="s-${id}">${title}</h2><p>Contenu fictif.</p></section>`

/** Placeholder HTML returned by the previews of the rendered CV, with the blocks the editor of a version reads. */
export const PREVIEW_HTML = `<html lang="fr"><head><title>CV fictif</title><style>
body { margin: 0; font-family: sans-serif; }
.cv-sheet { max-width: 794px; margin: 0 auto; padding: 60px; box-sizing: border-box; }
.cv-section { min-height: 260px; }
</style></head><body><main class="cv-sheet">
<header class="cv-head" data-section="summary"><h1>Aperçu fictif</h1></header>
${previewSection('skills', 'Compétences')}
${previewSection('experience', 'Parcours professionnel')}
${previewSection('education', 'Formations')}
${previewSection('sectors', 'Secteurs')}
</main></body></html>`
