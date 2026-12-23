/** Single table translating the business errors of accounts, CVs, versions, shares, clients, projects and missions into API errors. */
import {
  AuthRequiredError,
  CrossSiteRequestError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidCurrentPasswordError,
  InvalidRolesError,
  InvalidSessionError,
  PasswordChangeRequiredError,
  TemporaryPasswordExpiredError,
  UserDuplicateError,
  UserNotFoundError,
  WeakPasswordError,
} from '../services/auth.errors.ts'
import {
  ClientArchivedError,
  ClientContactNotFoundError,
  ClientDuplicateError,
  ClientInvalidReferenceError,
  ClientLabelRequiredError,
  ClientNotFoundError,
} from '../services/client.errors.ts'
import {
  AccessRequestNotFoundError,
  ConsultantNotFoundError,
  InvalidShareExpiryError,
  ShareEndedError,
  ShareFullError,
  ShareNotFoundError,
  ShareRecipientNotFoundError,
  UnknownSectorError,
  CvConflictError,
  OpenPreviousExperienceError,
  ConsultantInactiveError,
  VersionGapChangedError,
  VersionInvalidReferenceError,
  VersionLockedError,
  VersionNotArchivedError,
  VersionNotFoundError,
} from '../services/cv.errors.ts'
import {
  InvalidPeriodError,
  MissionDuplicateError,
  MissionInvalidReferenceError,
  MissionNotFoundError,
  ProjectDuplicateError,
  ProjectInvalidReferenceError,
  ProjectNotEmptyError,
  ProjectNotFoundError,
} from '../services/project.errors.ts'
import { SkillDisabledError } from '../services/referential.errors.ts'
import { MAX_SHARE_RECIPIENTS } from '../services/share.service.ts'
import { ApiError } from '../utils/api-error.ts'
import type { ErrorCode } from '../utils/api-error.ts'

/** Error class of the services. */
type ErrorClass = abstract new (...args: never[]) => Error

// An empty message keeps the error's own message, which carries details (reasons, sector name).
const CODES: [ErrorClass, ErrorCode, string][] = [
  [AuthRequiredError, 'AUTH_REQUIRED', 'Authentification requise.'],
  [InvalidSessionError, 'INVALID_TOKEN', 'Session invalide ou expirée.'],
  [
    PasswordChangeRequiredError,
    'PASSWORD_CHANGE_REQUIRED',
    'Changez votre mot de passe provisoire.',
  ],
  [
    CrossSiteRequestError,
    'CROSS_SITE_REQUEST',
    'Requête refusée : elle ne vient pas de l’application.',
  ],
  [ForbiddenError, 'FORBIDDEN', 'Action non autorisée pour votre rôle.'],
  [
    InvalidCredentialsError,
    'INVALID_CREDENTIALS',
    'Identifiants invalides, ou compte verrouillé temporairement après trop d’essais.',
  ],
  [
    TemporaryPasswordExpiredError,
    'TEMPORARY_PASSWORD_EXPIRED',
    'Mot de passe provisoire expiré : demandez-en un nouveau aux RH.',
  ],
  [
    InvalidCurrentPasswordError,
    'INVALID_CURRENT_PASSWORD',
    'Le mot de passe actuel est incorrect.',
  ],
  [WeakPasswordError, 'WEAK_PASSWORD', ''],
  [InvalidRolesError, 'VALIDATION_ERROR', ''],
  [UserNotFoundError, 'USER_NOT_FOUND', 'Compte introuvable.'],
  [UserDuplicateError, 'USER_DUPLICATE', 'Un compte utilise déjà cet e-mail.'],
  [ConsultantNotFoundError, 'CONSULTANT_NOT_FOUND', 'Consultant introuvable.'],
  [UnknownSectorError, 'CV_SECTOR_UNKNOWN', ''],
  [OpenPreviousExperienceError, 'VALIDATION_ERROR', 'Une expérience antérieure a une date de fin.'],
  [
    CvConflictError,
    'CV_CONFLICT',
    'Ce CV a été modifié depuis que vous l’avez ouvert. Relisez-le avant de continuer.',
  ],
  [SkillDisabledError, 'SKILL_DISABLED', ''],
  [VersionNotFoundError, 'VERSION_NOT_FOUND', 'Version introuvable.'],
  [
    VersionLockedError,
    'VERSION_LOCKED',
    'Une version envoyée ou archivée ne se modifie plus : dupliquez-la pour en envoyer une nouvelle.',
  ],
  [VersionInvalidReferenceError, 'VERSION_INVALID_REFERENCE', 'Ce client est inconnu ou archivé.'],
  [
    VersionNotArchivedError,
    'VERSION_NOT_ARCHIVED',
    'Seule une version archivée se supprime : archivez-la d’abord.',
  ],
  [
    VersionGapChangedError,
    'VERSION_GAP_CHANGED',
    'Le CV maître a encore changé : relisez les écarts avant de les reprendre.',
  ],
  [
    ConsultantInactiveError,
    'CONSULTANT_INACTIVE',
    'Ce consultant est désactivé : ses versions ne se modifient ni ne se partagent plus.',
  ],
  [ShareNotFoundError, 'SHARE_NOT_FOUND', 'Partage introuvable.'],
  [ShareRecipientNotFoundError, 'SHARE_RECIPIENT_NOT_FOUND', 'Destinataire introuvable.'],
  [ShareEndedError, 'SHARE_ENDED', 'Ce partage est terminé : partagez à nouveau la version.'],
  [
    ShareFullError,
    'SHARE_FULL',
    `Un partage compte au plus ${MAX_SHARE_RECIPIENTS} destinataires : partagez à nouveau la version.`,
  ],
  [InvalidShareExpiryError, 'VALIDATION_ERROR', ''],
  [
    AccessRequestNotFoundError,
    'ACCESS_REQUEST_NOT_FOUND',
    'Cette demande n’existe plus, ou a déjà été traitée.',
  ],
  [ClientNotFoundError, 'CLIENT_NOT_FOUND', 'Client introuvable.'],
  [ClientContactNotFoundError, 'CLIENT_CONTACT_NOT_FOUND', 'Contact introuvable.'],
  [ClientDuplicateError, 'CLIENT_DUPLICATE', ''],
  [
    ClientArchivedError,
    'CLIENT_ARCHIVED',
    'Ce client est archivé : restaurez-le pour modifier sa fiche ou ses contacts.',
  ],
  [ClientInvalidReferenceError, 'CLIENT_INVALID_REFERENCE', ''],
  [ClientLabelRequiredError, 'VALIDATION_ERROR', ''],
  [ProjectNotFoundError, 'PROJECT_NOT_FOUND', 'Projet introuvable.'],
  [ProjectDuplicateError, 'PROJECT_DUPLICATE', 'Ce client a déjà un projet de ce nom.'],
  [
    ProjectNotEmptyError,
    'PROJECT_NOT_EMPTY',
    'Ce projet a des missions : supprimez-les avant de supprimer le projet.',
  ],
  [ProjectInvalidReferenceError, 'PROJECT_INVALID_REFERENCE', 'Ce client est inconnu ou archivé.'],
  [MissionNotFoundError, 'MISSION_NOT_FOUND', 'Mission introuvable.'],
  [
    MissionDuplicateError,
    'MISSION_DUPLICATE',
    'Ce consultant a déjà une mission qui commence à cette date sur ce projet.',
  ],
  [
    MissionInvalidReferenceError,
    'MISSION_INVALID_REFERENCE',
    'Ce consultant est inconnu ou désactivé.',
  ],
  [InvalidPeriodError, 'VALIDATION_ERROR', ''],
]

/** API error of a business error, or `null` if the error is not one of the table. */
export const toDomainApiError = (err: unknown): ApiError | null => {
  const match = CODES.find(([type]) => err instanceof type)
  if (!match || !(err instanceof Error)) return null
  const [, code, message] = match
  return new ApiError(code, message || err.message)
}
