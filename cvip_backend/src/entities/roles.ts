/** Roles of the internal users, without any dependency: also read by the UI tests through the access table. */

/** Values of the PostgreSQL enumeration `user_role`. */
export const USER_ROLES = ['consultant', 'commercial', 'manager', 'hr', 'admin'] as const

/** Role of an internal user; an account may hold several. */
export type UserRole = (typeof USER_ROLES)[number]
