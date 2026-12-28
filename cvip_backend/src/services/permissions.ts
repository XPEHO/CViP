/** Access rights: the single table of the roles allowed for each capability, read by the services, the API documentation and the UI tests (hence no runtime import). */
import type { UserRole } from '../entities/roles.ts'

/** Roles allowed for each capability; a user holding several roles adds up their rights. */
export const PERMISSIONS = {
  /** Read every master CV, version and share (the consultant reads only their own CV, versions and shares). */
  readAllCvs: ['commercial', 'manager', 'hr', 'admin'],
  /** Edit the master CV of any consultant (the consultant edits their own). */
  editAnyMasterCv: ['admin'],
  /** Create, edit and share the commercial versions. */
  writeVersions: ['commercial', 'admin'],
  /** List the accounts, create, reset and disable the consultant accounts. */
  manageAccounts: ['hr', 'admin'],
  /** Give roles and manage the accounts that are not consultant only. */
  assignRoles: ['admin'],
  /** Create, edit and archive the clients and their contacts. */
  manageClients: ['commercial', 'admin'],
  /** Create, edit and delete the projects of the clients, and put consultants on them. */
  manageProjects: ['commercial', 'admin'],
  /** See who is on a mission, until when, and who has none. */
  readMissions: ['commercial', 'manager', 'admin'],
  /** Create, edit, merge and disable referential items (any signed-in user reads them). */
  writeReferentials: ['hr', 'admin'],
  /** Change the settings of the application (any signed-in user reads them). */
  manageSettings: ['admin'],
} as const satisfies Record<string, readonly UserRole[]>

/** Capability of the access table. */
export type Capability = keyof typeof PERMISSIONS

/** Capabilities, in a stable order. */
export const CAPABILITIES = Object.keys(PERMISSIONS) as Capability[]

/** Whether a user holding these roles has the capability. */
export const can = (user: { roles: readonly UserRole[] }, capability: Capability): boolean =>
  user.roles.some((role) => (PERMISSIONS[capability] as readonly UserRole[]).includes(role))

/** Capabilities of a user, as sent to the frontend so it never repeats the table. */
export const capabilitiesOf = (user: { roles: readonly UserRole[] }): Capability[] =>
  CAPABILITIES.filter((capability) => can(user, capability))

/** Every right and the roles that hold it, for the screen that shows them. */
export const rightsByRole = (): { capability: Capability | 'editOwnCv'; roles: UserRole[] }[] => [
  // Not a capability: a consultant edits their own CV because it is theirs.
  { capability: 'editOwnCv', roles: ['consultant'] },
  ...CAPABILITIES.map((capability) => ({ capability, roles: [...PERMISSIONS[capability]] })),
]
