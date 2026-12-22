/** Business errors of the projects and of the missions (independent of HTTP). */

/** No project with this identifier. */
export class ProjectNotFoundError extends Error {}

/** The client already has a project of this name. */
export class ProjectDuplicateError extends Error {}

/** The client chosen for a new project is unknown or archived. */
export class ProjectInvalidReferenceError extends Error {}

/** The project has missions: it cannot be deleted. */
export class ProjectNotEmptyError extends Error {}

/** No mission with this identifier, or not one of the consultant who asks. */
export class MissionNotFoundError extends Error {}

/** The consultant already has a mission starting that day on the project. */
export class MissionDuplicateError extends Error {}

/** The consultant chosen for a mission is unknown or deactivated. */
export class MissionInvalidReferenceError extends Error {}

/** A period ends before it starts. */
export class InvalidPeriodError extends Error {
  constructor() {
    super('Une date de fin ne peut pas précéder la date de début.')
  }
}
