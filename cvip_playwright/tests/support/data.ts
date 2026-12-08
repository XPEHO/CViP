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
    updated_at: inDays(0),
    ...overrides,
  }
}

/** Account as listed for HR. */
export function account(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    email: 'collaborateur@example.org',
    name: null,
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

/** Placeholder HTML returned by the previews of the rendered CV. */
export const PREVIEW_HTML = '<html lang="fr"><body><h1>Aperçu fictif</h1></body></html>'
