/** OpenAPI specification of the API, generated from the description of the routes and the access table. */
import {
  CV_SECTION_IDS,
  EXPERIENCE_CONTRACTS,
  EXPERIENCE_KINDS,
  MAX_FEATURED_CATEGORIES,
  MAX_SKILL_LEVEL,
} from 'cvip_cv_render/document'
import { CITATION_RULES } from '../entities/Client.ts'
import { CV_VERSION_STATUSES } from '../entities/CvVersion.ts'
import { PERIOD_STATUSES } from '../entities/Project.ts'
import { USER_ROLES } from '../entities/roles.ts'
import { CLIENT_LIMITS } from '../mappers/client.mapper.ts'
import { MAX_SHARE_DAYS, MAX_SHARE_RECIPIENTS } from '../services/share.service.ts'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../mappers/http.mapper.ts'
import { CV_MISSION_LIMITS } from '../mappers/cv.mapper.ts'
import { PROJECT_LIMITS } from '../mappers/project.mapper.ts'
import { CAPABILITIES, PERMISSIONS } from '../services/permissions.ts'
import { DIFF_FIELDS, DIFF_KINDS, DIFF_SECTION_IDS } from '../services/version-diff.ts'
import type { Capability } from '../services/permissions.ts'
import type { ReferentialDomain } from '../utils/api-error.ts'
import { PHONE_RE } from '../utils/validation.ts'

/** OpenAPI specification fragment (any JSON object). */
type Json = Record<string, unknown>

/** Description of a referential, used to generate its paths. */
interface ReferentialDoc {
  path: string
  tag: string
  schema: string
  /** Schema of the suggestions, when they carry more than the item. */
  suggestionSchema?: string
  domain: ReferentialDomain
  mergeable: boolean
}

const REFERENTIALS: ReferentialDoc[] = [
  {
    path: '/skills',
    tag: 'Compétences',
    schema: 'Skill',
    suggestionSchema: 'SkillSuggestion',
    domain: 'SKILL',
    mergeable: true,
  },
  {
    path: '/skill-levels',
    tag: 'Niveaux',
    schema: 'SkillLevel',
    domain: 'SKILL_LEVEL',
    mergeable: false,
  },
  { path: '/sectors', tag: 'Secteurs', schema: 'Sector', domain: 'SECTOR', mergeable: true },
  {
    path: '/certifications',
    tag: 'Certifications',
    schema: 'Certification',
    domain: 'CERTIFICATION',
    mergeable: true,
  },
]

/** Reference to a schema of `components.schemas`. */
const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` })
/** JSON content of a request or response, described by `schema`. */
const json = (schema: Json): Json => ({ content: { 'application/json': { schema } } })
/** Schema of an array whose elements follow `items`. */
const array = (items: Json): Json => ({ type: 'array', items })
/** Path parameter `id` (UUID) shared by the routes of an item. */
const idParam: Json = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
}
/** Path parameter `contactId` (UUID) of a client contact. */
const contactIdParam: Json = { ...idParam, name: 'contactId' }
/** Optional query parameter. */
const query = (name: string, schema: Json, description: string): Json => ({
  name,
  in: 'query',
  required: false,
  schema,
  description,
})

/** Error response in the `{ code, message, details? }` format. */
const errorResponse = (description: string): Json => ({ description, ...json(ref('Error')) })
/** Shared 400 response for invalid input. */
const validation = errorResponse('Entrée invalide (`VALIDATION_ERROR`)')
/** 404 response of a domain (`<DOMAIN>_NOT_FOUND`). */
const notFound = (domain: ReferentialDomain): Json => errorResponse(`\`${domain}_NOT_FOUND\``)
/** 409 response listing the possible error codes. */
const conflict = (codes: string[]): Json => errorResponse(codes.map((c) => `\`${c}\``).join(', '))

/** OpenAPI paths of a referential: list, read, create, update, and merge when it exists. */
const referentialPaths = (doc: ReferentialDoc): Json => {
  const { path, tag, schema, domain, mergeable } = doc
  const tags = [tag]
  const paths: Json = {
    [path]: {
      get: {
        tags,
        summary: 'Liste',
        parameters: [
          query('q', { type: 'string' }, 'Recherche (insensible à la casse)'),
          query('active', { type: 'boolean' }, 'Filtre sur l’état actif'),
          ...(mergeable
            ? [query('include_merged', { type: 'boolean' }, 'Inclut les éléments fusionnés')]
            : []),
        ],
        responses: { 200: { description: 'Liste', ...json(array(ref(schema))) }, 400: validation },
      },
      post: {
        tags,
        summary: 'Création',
        requestBody: { required: true, ...json(ref(`${schema}Input`)) },
        responses: {
          201: { description: 'Créé', ...json(ref(schema)) },
          400: validation,
          409: conflict([`${domain}_DUPLICATE`]),
        },
      },
    },
    [`${path}/{id}`]: {
      get: {
        tags,
        summary: 'Détail',
        parameters: [idParam],
        responses: {
          200: { description: 'Élément', ...json(ref(schema)) },
          400: validation,
          404: notFound(domain),
        },
      },
      patch: {
        tags,
        summary: 'Modification partielle',
        parameters: [idParam],
        requestBody: { required: true, ...json(ref(`${schema}Input`)) },
        responses: {
          200: { description: 'Modifié', ...json(ref(schema)) },
          400: validation,
          404: notFound(domain),
          409: conflict(
            mergeable ? [`${domain}_DUPLICATE`, `${domain}_MERGED`] : [`${domain}_DUPLICATE`],
          ),
        },
      },
    },
  }

  if (mergeable) {
    paths[`${path}/suggest`] = {
      get: {
        tags,
        summary: 'Autocomplétion',
        description:
          'Éléments actifs dont le nom, ou celui d’un doublon fusionné, correspond à la saisie.',
        parameters: [
          query('q', { type: 'string' }, 'Saisie'),
          query('limit', { type: 'integer', minimum: 1, maximum: 50, default: 10 }, 'Limite'),
        ],
        responses: {
          200: { description: 'Suggestions', ...json(array(ref(doc.suggestionSchema ?? schema))) },
          400: validation,
        },
      },
    }
    paths[`${path}/{id}/merge`] = {
      post: {
        tags,
        summary: 'Fusionne un doublon dans un élément canonique',
        parameters: [idParam],
        requestBody: { required: true, ...json(ref('MergeRequest')) },
        responses: {
          200: { description: 'Élément canonique', ...json(ref(schema)) },
          400: validation,
          404: notFound(domain),
          409: conflict([
            `${domain}_ALREADY_MERGED`,
            `${domain}_TARGET_MERGED`,
            `${domain}_TARGET_INACTIVE`,
          ]),
        },
      },
    }
  }
  return paths
}

const extraPaths: Json = {
  '/skills/resolve': {
    post: {
      tags: ['Compétences'],
      summary: 'Résout une saisie libre',
      description:
        'Renvoie la compétence existante (200) ou la crée (201) ; un nom fusionné renvoie l’élément canonique.',
      requestBody: { required: true, ...json(ref('ResolveRequest')) },
      responses: {
        200: { description: 'Compétence existante', ...json(ref('Skill')) },
        201: { description: 'Compétence créée', ...json(ref('Skill')) },
        400: validation,
        409: conflict(['SKILL_DISABLED']),
      },
    },
  },
  '/skills/to-review': {
    get: {
      tags: ['Compétences'],
      summary: 'Compétences à vérifier, avec leur auteur',
      responses: { 200: { description: 'Liste', ...json(array(ref('SkillToReview'))) } },
    },
  },
  '/skills/category': {
    put: {
      tags: ['Compétences'],
      summary: 'Donne une catégorie à plusieurs compétences',
      requestBody: { required: true, ...json(ref('CategoryAssignment')) },
      responses: { 204: { description: 'Catégorie donnée' }, 400: validation },
    },
  },
  '/skill-categories': {
    get: {
      tags: ['Catégories'],
      summary: 'Catégories, dans l’ordre des listes de choix',
      responses: { 200: { description: 'Liste', ...json(array(ref('SkillCategory'))) } },
    },
    post: {
      tags: ['Catégories'],
      summary: 'Création, après les autres',
      requestBody: { required: true, ...json(ref('SkillCategoryInput')) },
      responses: {
        201: { description: 'Créée', ...json(ref('SkillCategory')) },
        400: validation,
        409: conflict(['SKILL_CATEGORY_DUPLICATE']),
      },
    },
  },
  '/skill-categories/order': {
    put: {
      tags: ['Catégories'],
      summary: 'Ordonne toutes les catégories',
      requestBody: { required: true, ...json(ref('OrderRequest')) },
      responses: {
        200: { description: 'Liste', ...json(array(ref('SkillCategory'))) },
        400: validation,
      },
    },
  },
  '/skill-categories/{id}': {
    patch: {
      tags: ['Catégories'],
      summary: 'Renomme',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('SkillCategoryInput')) },
      responses: {
        200: { description: 'Modifiée', ...json(ref('SkillCategory')) },
        400: validation,
        404: notFound('SKILL_CATEGORY'),
        409: conflict(['SKILL_CATEGORY_DUPLICATE']),
      },
    },
    delete: {
      tags: ['Catégories'],
      summary: 'Supprime une catégorie vide',
      parameters: [idParam],
      responses: {
        204: { description: 'Supprimée' },
        404: notFound('SKILL_CATEGORY'),
        409: conflict(['SKILL_CATEGORY_NOT_EMPTY']),
      },
    },
  },
  '/skill-categories/{id}/merge': {
    post: {
      tags: ['Catégories'],
      summary: 'Déplace les compétences dans une autre catégorie et supprime celle-ci',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('MergeRequest')) },
      responses: {
        200: { description: 'Catégorie conservée', ...json(ref('SkillCategory')) },
        400: validation,
        404: notFound('SKILL_CATEGORY'),
      },
    },
  },
  '/skill-levels/order': {
    put: {
      tags: ['Niveaux'],
      summary: 'Réordonne des niveaux',
      description: 'Redistribue, dans l’ordre fourni, les rangs que ces niveaux occupent déjà.',
      requestBody: { required: true, ...json(ref('OrderRequest')) },
      responses: {
        200: { description: 'Échelle complète', ...json(array(ref('SkillLevel'))) },
        400: validation,
        404: notFound('SKILL_LEVEL'),
      },
    },
  },
  '/health': {
    get: {
      tags: ['Santé'],
      summary: 'État de l’API et de la base',
      responses: {
        200: { description: 'Base joignable', ...json(ref('Health')) },
        503: { description: 'Base injoignable', ...json(ref('Health')) },
      },
    },
  },
}

/** Schema of a UUID identifier. */
const uuid: Json = { type: 'string', format: 'uuid' }
/** Nullable variant of a schema. */
const nullable = (schema: Json): Json => ({ ...schema, nullable: true })

/** A client named by another record. */
const clientName: Json = { type: 'object', properties: { id: uuid, name: { type: 'string' } } }
/** Client given to a version. */
const versionClientId: Json = {
  ...nullable(uuid),
  description: 'Client actif pour qui la version est préparée, `null` pour aucun',
}
/** Identifiers of differences between a version and the master CV. */
const gapIds: Json = array({ type: 'string', pattern: '^[0-9a-f]{16}$' })

/** Contact fields of an account, shown as the business engineer on the CVs it sends. */
const accountContact: Record<string, Json> = {
  name: {
    ...nullable({ type: 'string' }),
    description: 'Nom affiché dans l’encart « Ingénieur d’affaires » des CV envoyés par ce compte',
  },
  phone: nullable({ type: 'string', pattern: PHONE_RE.source }),
}
/** Fields of a client contact, as written and as read. */
const contactFields: Record<string, Json> = {
  name: { type: 'string', maxLength: CLIENT_LIMITS.person },
  job_title: nullable({ type: 'string', maxLength: CLIENT_LIMITS.person }),
  email: nullable({ type: 'string', format: 'email' }),
  phone: nullable({ type: 'string', pattern: PHONE_RE.source }),
}
/** Fields of a client sheet that are written, as written and as read. */
const clientFields: Record<string, Json> = {
  name: {
    type: 'string',
    maxLength: CLIENT_LIMITS.name,
    description: 'Raison sociale, unique à la casse près',
  },
  siret: nullable({
    type: 'string',
    description: '14 chiffres, avec ou sans espaces ; aucun contrôle de clé',
  }),
  sector_id: nullable(uuid),
  address: nullable({ type: 'string', maxLength: CLIENT_LIMITS.address }),
  postal_code: nullable({ type: 'string', maxLength: CLIENT_LIMITS.postalCode }),
  city: nullable({ type: 'string', maxLength: CLIENT_LIMITS.place }),
  country: nullable({ type: 'string', maxLength: CLIENT_LIMITS.place }),
  email_domain: nullable({
    type: 'string',
    description: 'Avec ou sans « @ » à l’écriture ; lu sans « @ » et en minuscules',
  }),
  citation_rule: {
    type: 'string',
    enum: [...CITATION_RULES],
    default: 'citable',
    description:
      'Présentation du client sur les CV : son nom, le libellé anonymisé, ou aucune mention',
  },
  anonymized_label: nullable({
    type: 'string',
    maxLength: CLIENT_LIMITS.label,
    description: 'Obligatoire avec la règle `anonymized`',
  }),
}
/** Schema of a calendar date. */
const day: Json = { type: 'string', format: 'date' }
/** Schema of the names of skills, resolved in the referential when written. */
const skillNames: Json = {
  type: 'array',
  maxItems: PROJECT_LIMITS.skills,
  items: { type: 'string', maxLength: PROJECT_LIMITS.skill },
  description:
    'Noms de compétences ; à l’écriture, remplace toute la liste et crée dans le référentiel ce qui n’y est pas',
}
/** Schema of the state of a project or of a mission, deduced from its dates. */
const periodStatus: Json = { type: 'string', enum: [...PERIOD_STATUSES] }
/** Fields of a project that can change, as written and as read. */
const projectFields: Record<string, Json> = {
  name: {
    type: 'string',
    maxLength: PROJECT_LIMITS.name,
    description: 'Unique chez le client, à la casse près',
  },
  description: { type: 'string', description: 'Markdown limité (gras, listes), sans HTML' },
  start_on: day,
  end_on: nullable(day),
  skills: skillNames,
}
/** Fields of a mission entered by the commercial, as written and as read. */
const missionFields: Record<string, Json> = {
  role: { type: 'string', maxLength: PROJECT_LIMITS.role },
  occupancy: {
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 100,
    description: 'Taux d’occupation, en %',
  },
  start_on: day,
  planned_end_on: nullable(day),
  actual_end_on: nullable(day),
}
/** Schema of an ISO 8601 date and time. */
const date: Json = { type: 'string', format: 'date-time' }
/** Recipients a link is created for. */
const newRecipients: Json = {
  type: 'array',
  minItems: 1,
  maxItems: MAX_SHARE_RECIPIENTS,
  items: {
    type: 'object',
    required: ['name', 'email'],
    properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' } },
  },
}
/** Version a share or an access request is about, with its consultant. */
const sharedVersion: Json = {
  version: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      status: { type: 'string', enum: [...CV_VERSION_STATUSES] },
    },
  },
  consultant: {
    type: 'object',
    properties: { id: uuid, first_name: { type: 'string' }, last_name: { type: 'string' } },
  },
}
/** Properties shared by mergeable referentials. */
const mergeable: Json = {
  id: uuid,
  merged_into_id: nullable(uuid),
  active: { type: 'boolean' },
  created_at: date,
  updated_at: date,
}

const schemas: Json = {
  Settings: {
    type: 'object',
    properties: {
      stale_after_days: {
        type: 'integer',
        minimum: 1,
        description: 'Jours après lesquels un CV est à mettre à jour',
      },
      retention_days: {
        type: 'integer',
        minimum: 1,
        description: 'Jours de conservation prévus des données d’un consultant désactivé',
      },
    },
  },
  Error: {
    type: 'object',
    required: ['code', 'message'],
    properties: {
      code: { type: 'string', description: 'Code stable, sur lequel le frontend se base' },
      message: { type: 'string' },
      details: {},
    },
  },
  Health: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['ok', 'degraded'] },
      db: { type: 'string', enum: ['connected', 'unavailable'] },
    },
  },
  MergeRequest: {
    type: 'object',
    required: ['target_id'],
    properties: { target_id: uuid },
  },
  OrderRequest: {
    type: 'object',
    required: ['ids'],
    properties: { ids: { type: 'array', minItems: 1, uniqueItems: true, items: uuid } },
  },
  ResolveRequest: {
    type: 'object',
    required: ['name'],
    properties: {
      name: { type: 'string' },
      category_id: { ...nullable(uuid), description: 'Catégorie, retenue à la création seulement' },
    },
  },
  SkillToReview: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      author_name: nullable({ type: 'string' }),
      author_consultant_id: nullable(uuid),
    },
  },
  CategoryAssignment: {
    type: 'object',
    required: ['ids', 'category_id'],
    properties: { ids: array(uuid), category_id: nullable(uuid) },
  },
  SkillCategory: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      name_en: nullable({ type: 'string' }),
      skill_count: { type: 'integer' },
    },
  },
  SkillCategoryInput: {
    type: 'object',
    properties: { name: { type: 'string' }, name_en: nullable({ type: 'string' }) },
  },
  Skill: {
    type: 'object',
    properties: {
      ...mergeable,
      consultant_count: {
        type: 'integer',
        description: 'Consultants actifs qui l’ont sur leur CV',
      },
      name: { type: 'string' },
      needs_review: { type: 'boolean', description: 'En attente de la vérification des RH' },
      kind: { type: 'string', enum: ['technical', 'functional'] },
      category_id: nullable(uuid),
      category: nullable({ type: 'string' }),
    },
  },
  SkillSuggestion: {
    allOf: [
      ref('Skill'),
      {
        type: 'object',
        properties: {
          consultant_count: {
            type: 'integer',
            minimum: 0,
            description: 'Consultants actifs qui ont déclaré la compétence sur leur CV maître',
          },
        },
      },
    ],
  },
  SkillInput: {
    type: 'object',
    required: ['name'],
    properties: {
      name: { type: 'string' },
      kind: { type: 'string', enum: ['technical', 'functional'] },
      needs_review: { type: 'boolean' },
      category_id: nullable(uuid),
      active: { type: 'boolean' },
    },
  },
  SkillLevel: {
    type: 'object',
    properties: {
      id: uuid,
      label_fr: { type: 'string' },
      label_en: nullable({ type: 'string' }),
      rank: { type: 'integer', minimum: 1 },
      active: { type: 'boolean' },
    },
  },
  SkillLevelInput: {
    type: 'object',
    required: ['label_fr', 'rank'],
    properties: {
      label_fr: { type: 'string' },
      label_en: nullable({ type: 'string' }),
      rank: { type: 'integer', minimum: 1 },
      active: { type: 'boolean' },
    },
  },
  Sector: {
    type: 'object',
    properties: {
      ...mergeable,
      consultant_count: {
        type: 'integer',
        description: 'Consultants actifs qui l’ont sur leur CV',
      },
      name_fr: { type: 'string' },
      name_en: nullable({ type: 'string' }),
    },
  },
  SectorInput: {
    type: 'object',
    required: ['name_fr'],
    properties: {
      name_fr: { type: 'string' },
      name_en: nullable({ type: 'string' }),
      active: { type: 'boolean' },
    },
  },
  Certification: {
    type: 'object',
    properties: {
      ...mergeable,
      consultant_count: {
        type: 'integer',
        description: 'Consultants actifs qui l’ont sur leur CV',
      },
      name: { type: 'string' },
      organization: nullable({ type: 'string' }),
    },
  },
  CertificationInput: {
    type: 'object',
    required: ['name'],
    properties: {
      name: { type: 'string' },
      organization: nullable({ type: 'string' }),
      active: { type: 'boolean' },
    },
  },
  Role: { type: 'string', enum: [...USER_ROLES] },
  LoginRequest: {
    type: 'object',
    required: ['email', 'password'],
    properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } },
  },
  PasswordChangeRequest: {
    type: 'object',
    required: ['current_password', 'new_password'],
    properties: {
      current_password: { type: 'string' },
      new_password: {
        type: 'string',
        description:
          '12 caractères et trois types parmi minuscules, majuscules, chiffres, symboles',
      },
    },
  },
  AuthUser: {
    type: 'object',
    properties: {
      id: uuid,
      email: { type: 'string' },
      name: nullable({ type: 'string' }),
      roles: array(ref('Role')),
      consultant_id: nullable(uuid),
      must_change_password: { type: 'boolean' },
      capabilities: array({ type: 'string', enum: CAPABILITIES }),
    },
  },
  Session: { type: 'object', properties: { user: ref('AuthUser') } },
  Account: {
    type: 'object',
    properties: {
      id: uuid,
      email: { type: 'string' },
      ...accountContact,
      roles: array(ref('Role')),
      first_name: nullable({ type: 'string' }),
      last_name: nullable({ type: 'string' }),
      consultant_id: nullable(uuid),
      active: { type: 'boolean' },
      must_change_password: { type: 'boolean' },
      temporary_password_expires_at: nullable(date),
      locked_until: {
        ...nullable(date),
        description:
          'Fin du verrou en cours depuis au moins une adresse cliente (5 échecs de connexion) ; null sinon',
      },
      created_at: date,
      manageable: {
        type: 'boolean',
        description: 'L’utilisateur connecté peut réinitialiser, désactiver ou modifier ce compte',
      },
    },
  },
  AccountCreated: {
    allOf: [
      ref('Account'),
      { type: 'object', properties: { temporary_password: { type: 'string' } } },
    ],
  },
  AccountRequest: {
    type: 'object',
    required: ['email', 'roles'],
    properties: {
      email: { type: 'string', format: 'email' },
      roles: { ...array(ref('Role')), minItems: 1, uniqueItems: true },
      first_name: { type: 'string', description: 'Obligatoire avec le rôle consultant' },
      last_name: { type: 'string', description: 'Obligatoire avec le rôle consultant' },
      ...accountContact,
    },
  },
  Right: {
    type: 'object',
    properties: { capability: { type: 'string' }, roles: array(ref('Role')) },
  },
  AccountUpdate: {
    type: 'object',
    description: 'Au moins un champ ; null efface le nom ou le téléphone.',
    properties: {
      email: { type: 'string', format: 'email', description: 'Identifiant de connexion' },
      active: { type: 'boolean' },
      roles: { ...array(ref('Role')), minItems: 1, uniqueItems: true },
      first_name: { type: 'string', description: 'Fiche du consultant' },
      last_name: { type: 'string', description: 'Fiche du consultant' },
      ...accountContact,
    },
  },
  ClientOwner: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string', description: 'Nom du compte, à défaut son e-mail' },
    },
  },
  ClientContact: { type: 'object', properties: { id: uuid, ...contactFields } },
  ClientContactInput: { type: 'object', required: ['name'], properties: contactFields },
  ClientContactUpdate: { type: 'object', minProperties: 1, properties: contactFields },
  ClientSummary: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      sector_id: nullable(uuid),
      sector_name: nullable({ type: 'string' }),
      city: nullable({ type: 'string' }),
      owner_id: uuid,
      owner_name: { type: 'string' },
      contact_count: { type: 'integer', minimum: 0 },
      project_count: { type: 'integer', minimum: 0 },
      archived_at: nullable(date),
    },
  },
  ClientPage: {
    type: 'object',
    properties: {
      items: array(ref('ClientSummary')),
      total: {
        type: 'integer',
        minimum: 0,
        description: 'Nombre de clients qui répondent aux critères, toutes pages confondues',
      },
    },
  },
  Client: {
    type: 'object',
    properties: {
      id: uuid,
      ...clientFields,
      sector_name: nullable({ type: 'string' }),
      owner_id: uuid,
      owner_name: { type: 'string' },
      archived_at: nullable(date),
      created_at: date,
      contacts: array(ref('ClientContact')),
    },
  },
  ClientInput: {
    type: 'object',
    required: ['name'],
    properties: {
      ...clientFields,
      owner_id: {
        ...uuid,
        description: 'Responsable d’affaires ; le compte connecté par défaut',
      },
    },
  },
  ClientUpdate: {
    type: 'object',
    minProperties: 1,
    properties: { ...clientFields, owner_id: uuid },
  },
  ProjectSummary: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      client_id: uuid,
      client_name: { type: 'string' },
      start_on: day,
      end_on: nullable(day),
      status: periodStatus,
      consultant_count: {
        type: 'integer',
        minimum: 0,
        description: 'Consultants différents qui ont une mission sur le projet',
      },
      consultants: array({ type: 'object', properties: { id: uuid, name: { type: 'string' } } }),
      skills: array({ type: 'string' }),
    },
  },
  ProjectPage: {
    type: 'object',
    properties: {
      items: array(ref('ProjectSummary')),
      total: { type: 'integer', minimum: 0 },
    },
  },
  Project: {
    type: 'object',
    properties: {
      id: uuid,
      ...projectFields,
      client_id: uuid,
      client_name: { type: 'string' },
      cv_label: {
        type: 'string',
        description: 'Libellé du projet sur les CV, selon la règle de présentation du client',
      },
      sector_name: nullable({ type: 'string' }),
      owner_name: { type: 'string', description: 'Responsable d’affaires du client' },
      status: periodStatus,
      consultant_count: { type: 'integer', minimum: 0 },
      consultants: array({ type: 'object', properties: { id: uuid, name: { type: 'string' } } }),
      created_at: date,
      missions: array(ref('Mission')),
    },
  },
  ProjectInput: {
    type: 'object',
    required: ['client_id', 'name', 'start_on'],
    properties: { client_id: uuid, ...projectFields },
  },
  ProjectUpdate: { type: 'object', minProperties: 1, properties: projectFields },
  Mission: {
    type: 'object',
    properties: {
      id: uuid,
      project_id: uuid,
      consultant_id: uuid,
      consultant_name: { type: 'string' },
      consultant_job_title: {
        ...nullable({ type: 'string' }),
        description: 'Poste écrit sur le CV maître du consultant',
      },
      ...missionFields,
      status: {
        ...periodStatus,
        description: 'Terminée une fois passée sa fin réelle, quelle que soit la fin prévue',
      },
      described: {
        type: 'boolean',
        description: 'Le consultant a décrit ses réalisations et son environnement technique',
      },
    },
  },
  MissionInput: {
    type: 'object',
    required: ['consultant_id', 'role', 'start_on'],
    properties: { consultant_id: uuid, ...missionFields },
  },
  MissionUpdate: { type: 'object', minProperties: 1, properties: missionFields },
  MissionOverview: {
    type: 'object',
    properties: {
      consultants: array({
        type: 'object',
        properties: {
          id: uuid,
          name: { type: 'string' },
          job_title: nullable({ type: 'string' }),
        },
      }),
      missions: array({
        type: 'object',
        properties: {
          id: uuid,
          consultant_id: uuid,
          project_id: uuid,
          project_name: { type: 'string' },
          client_id: uuid,
          client_name: { type: 'string' },
          role: { type: 'string' },
          start_on: day,
          planned_end_on: nullable(day),
          actual_end_on: nullable(day),
          status: { type: 'string', enum: ['upcoming', 'ongoing'] },
        },
      }),
    },
  },
  DeclaredMission: {
    type: 'object',
    properties: {
      id: uuid,
      consultant_id: uuid,
      consultant_name: { type: 'string' },
      client_id: {
        ...nullable(uuid),
        description: 'Vide si le consultant a écrit le nom du client',
      },
      client_name: { type: 'string' },
      project_name: nullable({ type: 'string' }),
      role: { type: 'string' },
      start_on: day,
    },
  },
  DeclaredMissionInput: {
    type: 'object',
    description: 'Donner soit `project_id`, soit `project_name`',
    required: ['client_id', 'role', 'start_on'],
    properties: {
      client_id: {
        ...nullable(uuid),
        description: 'Vide pour créer le client sous le nom écrit par le consultant',
      },
      project_id: { ...nullable(uuid), description: 'Projet existant de ce client' },
      project_name: {
        ...nullable({ type: 'string', maxLength: PROJECT_LIMITS.name }),
        description: 'Nom du projet à créer, à la place de `project_id`',
      },
      role: missionFields.role,
      occupancy: missionFields.occupancy,
      start_on: day,
      planned_end_on: nullable(day),
    },
  },
  CvMission: {
    type: 'object',
    description:
      'Mission derrière une expérience du CV maître, donnée seulement à qui peut modifier ce CV',
    properties: {
      id: {
        ...nullable(uuid),
        description: 'À renvoyer tel quel à l’enregistrement ; vide pour une mission à ajouter',
      },
      linked: {
        type: 'boolean',
        description:
          'Vrai pour une mission saisie par un commercial : poste, client et dates viennent d’elle, et ce qui en est envoyé est ignoré',
      },
      client_id: { ...nullable(uuid), description: 'Vide si le nom du client est écrit librement' },
      client_name: {
        type: 'string',
        description: 'Vrai nom du client, que le CV ne cite pas toujours',
      },
      project_name: nullable({ type: 'string', maxLength: CV_MISSION_LIMITS.project }),
      team_context: nullable({ type: 'string', maxLength: CV_MISSION_LIMITS.teamContext }),
      owner_name: {
        ...nullable({ type: 'string' }),
        description: 'Responsable d’affaires à qui demander une correction',
      },
      kept_apart_from: {
        ...array(uuid),
        description: 'Missions du commercial que le consultant dit différentes de celle-ci',
      },
      twin_id: {
        ...nullable(uuid),
        description: 'Mission du commercial qui semble être la même : même client, mêmes dates',
      },
    },
  },
  SkillOption: { type: 'object', properties: { id: uuid, name: { type: 'string' } } },
  Consultant: {
    type: 'object',
    properties: {
      id: uuid,
      first_name: { type: 'string' },
      last_name: { type: 'string' },
      job_title: nullable({ type: 'string' }),
      years_of_experience: nullable({ type: 'integer' }),
      cv_updated_at: date,
      cv_confirmed_at: { ...date, nullable: true },
      city: nullable({ type: 'string' }),
      active: {
        type: 'boolean',
        description: 'Faux une fois le consultant désactivé : ses versions ne se modifient plus',
      },
      skills: {
        ...array({ type: 'string' }),
        description: 'Compétences du CV maître, dans l’ordre du CV',
      },
    },
  },
  CvSkill: {
    type: 'object',
    required: ['name'],
    properties: {
      name: { type: 'string', description: 'Nom du référentiel ; un nom inconnu y est ajouté' },
      category: {
        ...nullable({ type: 'string' }),
        description: 'Catégorie du référentiel, ignorée à l’enregistrement du CV maître',
      },
      level: nullable({ type: 'integer', minimum: 1, maximum: MAX_SKILL_LEVEL }),
      years: nullable({ type: 'integer', minimum: 0, maximum: 60 }),
      hidden: { type: 'boolean', description: 'Version seulement : compétence absente du CV' },
    },
  },
  CvContent: {
    type: 'object',
    description: 'Textes en Markdown limité (gras, italique, listes) ; le HTML est refusé.',
    properties: {
      first_name: { type: 'string', description: 'Lu depuis la fiche consultant' },
      last_name: { type: 'string', description: 'Lu depuis la fiche consultant' },
      job_title: { type: 'string' },
      years_of_experience: nullable({ type: 'integer', minimum: 0, maximum: 60 }),
      summary: { type: 'string' },
      ai_expertise: { type: 'string', description: 'Expertise IA : usage professionnel de l’IA' },
      skills: array(ref('CvSkill')),
      languages: array({ type: 'object' }),
      education: array({ type: 'object' }),
      certifications: array({ type: 'object' }),
      experiences: array({
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: [...EXPERIENCE_KINDS],
            description: 'Mission XPEHO ou expérience antérieure ; mission par défaut',
          },
          contract: {
            type: 'string',
            enum: [...EXPERIENCE_CONTRACTS],
            description:
              'Alternance ou stage, sur une expérience antérieure seulement ; absent sinon',
          },
          company: {
            type: 'string',
            description: 'Vide pour une mission dont le client ne doit pas être mentionné',
          },
          mission: ref('CvMission'),
        },
      }),
      sectors: {
        ...array({ type: 'string' }),
        description: 'Secteurs du référentiel pour le CV maître ; saisie libre dans une version',
      },
      interests: { type: 'string' },
    },
  },
  MasterCv: {
    type: 'object',
    properties: {
      content: ref('CvContent'),
      upcoming_missions: {
        ...array({
          type: 'object',
          properties: {
            client_name: { type: 'string' },
            project_name: { type: 'string' },
            role: { type: 'string' },
            start_on: day,
          },
        }),
        description:
          'Missions pas encore commencées, qui rejoindront le CV à leur premier jour ; vide pour qui ne peut pas modifier le CV',
      },
      updated_at: date,
      confirmed_at: { ...date, nullable: true },
      consultant_active: {
        type: 'boolean',
        description: 'Faux une fois le consultant désactivé : ses versions ne s’écrivent plus',
      },
      city: { ...nullable({ type: 'string' }), description: 'Ville du consultant, hors du CV' },
    },
  },
  MasterCvInput: {
    type: 'object',
    required: ['content'],
    properties: { content: ref('CvContent') },
  },
  CvLayout: {
    type: 'object',
    properties: {
      order: array({ type: 'string', enum: [...CV_SECTION_IDS] }),
      hidden: array({ type: 'string', enum: [...CV_SECTION_IDS] }),
      featured_categories: {
        ...array({ type: 'string' }),
        maxItems: MAX_FEATURED_CATEGORIES,
        description:
          'Catégories de compétences en tuiles sous le profil, choisies pour l’appel d’offres',
      },
      anonymized: { type: 'boolean' },
    },
  },
  VersionSummary: {
    type: 'object',
    properties: {
      id: uuid,
      consultant_id: uuid,
      client: {
        ...nullable(clientName),
        description: 'Client pour qui la version est préparée ; jamais montré sur le CV',
      },
      name: { type: 'string' },
      status: { type: 'string', enum: [...CV_VERSION_STATUSES] },
      source_updated_at: date,
      outdated: {
        type: 'boolean',
        description:
          'Il reste au moins un écart à reprendre ou à garder : le CV maître a changé, ou le référentiel a renommé, fusionné ou recatégorisé une de ses compétences',
      },
      created_at: date,
      updated_at: date,
    },
  },
  OwnedVersion: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      status: { type: 'string', enum: [...CV_VERSION_STATUSES] },
      updated_at: date,
      client: nullable(clientName),
      consultant: {
        type: 'object',
        properties: { id: uuid, first_name: { type: 'string' }, last_name: { type: 'string' } },
      },
      gaps: { type: 'integer', description: 'Écarts à reprendre ou à garder' },
    },
  },
  Version: {
    allOf: [
      ref('VersionSummary'),
      {
        type: 'object',
        properties: {
          content: ref('CvContent'),
          layout: ref('CvLayout'),
          consultant_active: {
            type: 'boolean',
            description:
              'Donné par `GET /versions/{id}` : faux une fois le consultant désactivé, la version se lit mais ne se modifie, ne se duplique ni ne se partage plus',
          },
        },
      },
    ],
  },
  VersionCreate: {
    type: 'object',
    required: ['name'],
    properties: { name: { type: 'string' }, client_id: versionClientId },
  },
  VersionCopy: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Par défaut, celui de l’original suivi de « (copie) »' },
      client_id: { ...versionClientId, description: 'Par défaut, celui de l’original' },
    },
  },
  ResyncRequest: {
    type: 'object',
    required: ['take'],
    properties: {
      take: { ...gapIds, description: 'Écarts à reprendre, par leur `id`' },
      content: ref('CvContent'),
      layout: ref('CvLayout'),
    },
  },
  VersionDiff: {
    type: 'object',
    required: ['sections'],
    properties: {
      sections: array({
        type: 'object',
        required: ['section', 'entries'],
        properties: {
          section: { type: 'string', enum: [...DIFF_SECTION_IDS] },
          entries: array({
            type: 'object',
            required: ['id', 'kind'],
            properties: {
              id: {
                type: 'string',
                description:
                  'Désigne ce que le CV maître a changé : un nouveau changement au même endroit donne un autre identifiant',
              },
              kind: { type: 'string', enum: [...DIFF_KINDS] },
              name: {
                type: 'string',
                description: 'Absent pour la valeur unique d’une rubrique (titre, synthèse…)',
              },
              start_date: {
                type: 'string',
                format: 'date',
                description:
                  'Début d’une expérience : la distingue d’une autre dans la même société',
              },
              details: {
                ...array({
                  type: 'object',
                  required: ['field', 'value'],
                  properties: {
                    field: { type: 'string', enum: [...DIFF_FIELDS] },
                    value: { type: 'string' },
                  },
                }),
                description: 'Champs renseignés d’un élément ajouté ou supprimé',
              },
              changes: array({
                type: 'object',
                required: ['field', 'before', 'after'],
                properties: {
                  field: { type: 'string', enum: [...DIFF_FIELDS] },
                  before: { type: ['string', 'null'] },
                  after: { type: ['string', 'null'] },
                },
              }),
            },
          }),
        },
      }),
    },
  },
  ResyncedDraft: {
    type: 'object',
    properties: {
      content: ref('CvContent'),
      layout: ref('CvLayout'),
      removed_featured_categories: {
        ...array({ type: 'string' }),
        description:
          'Catégories retirées des tuiles : plus aucune compétence affichée ne les porte',
      },
    },
  },
  VersionUpdate: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      status: { type: 'string', enum: [...CV_VERSION_STATUSES] },
      client_id: versionClientId,
      content: ref('CvContent'),
      layout: ref('CvLayout'),
      settled_gaps: {
        ...gapIds,
        description:
          'Écarts tranchés, repris ou gardés : ils ne comptent plus, sauf nouveau changement du CV maître au même endroit. Un identifiant inconnu est ignoré',
      },
    },
  },
  ShareRequest: {
    type: 'object',
    required: ['recipients'],
    properties: {
      recipients: newRecipients,
      expires_in_days: { type: 'integer', minimum: 1, maximum: MAX_SHARE_DAYS, default: 30 },
      allow_download: { type: 'boolean', default: false },
    },
  },
  IssuedShare: {
    type: 'object',
    properties: {
      expires_at: date,
      allow_download: { type: 'boolean' },
      recipients: array({
        type: 'object',
        properties: {
          id: uuid,
          name: { type: 'string' },
          email: { type: 'string' },
          path: { type: 'string', description: 'Lien personnel `/p/{token}`' },
          password: { type: 'string' },
        },
      }),
    },
  },
  ShareRecipientsRequest: {
    type: 'object',
    required: ['recipients'],
    properties: { recipients: newRecipients },
  },
  ShareExpiryRequest: {
    type: 'object',
    required: ['expires_at'],
    properties: { expires_at: date },
  },
  ListedShare: {
    allOf: [
      ref('Share'),
      {
        type: 'object',
        properties: {
          ...sharedVersion,
          client: nullable(clientName),
        },
      },
    ],
  },
  SharePage: {
    type: 'object',
    properties: { items: array(ref('ListedShare')), total: { type: 'integer' } },
  },
  LockedLink: {
    type: 'object',
    properties: {
      recipient_id: uuid,
      recipient_name: { type: 'string' },
      client: nullable({ ...clientName, description: 'Client de la version' }),
      locked_at: date,
      ...sharedVersion,
    },
  },
  AccessRequest: {
    type: 'object',
    properties: {
      id: uuid,
      name: { type: 'string' },
      email: { type: 'string' },
      company: { type: 'string' },
      created_at: date,
      asked_from: { type: 'string', description: 'Destinataire dont le lien a servi à demander' },
      shared_by: nullable({ type: 'string', description: 'Compte qui a partagé la version' }),
      share: {
        type: 'object',
        properties: { id: uuid, expires_at: date, ended: { type: 'boolean' } },
      },
      ...sharedVersion,
    },
  },
  Share: {
    type: 'object',
    properties: {
      id: uuid,
      expires_at: date,
      allow_download: { type: 'boolean' },
      revoked_at: nullable(date),
      created_at: date,
      recipients: array({
        type: 'object',
        properties: {
          id: uuid,
          name: { type: 'string' },
          email: { type: 'string' },
          revoked_at: nullable(date),
          views: { type: 'integer' },
          downloads: { type: 'integer' },
          last_viewed_at: nullable(date),
        },
      }),
    },
  },
}

/**
 * Access of an operation: public, any session (even with a temporary password), a session whose password
 * was changed, or a capability of the access table (`own-cv`: the consultant's own CV, or `readAllCvs`).
 */
type Access = 'public' | 'pending' | 'session' | 'own-cv' | 'client-names' | Capability

/** French names of the roles, for the 403 descriptions. */
const ROLE_NAMES: Record<string, string> = {
  consultant: 'consultants',
  commercial: 'commerciaux',
  manager: 'managers',
  hr: 'RH',
  admin: 'administrateurs',
}

/** Roles of a capability, in words. */
const rolesOf = (capability: Capability): string =>
  PERMISSIONS[capability].map((role) => ROLE_NAMES[role]).join(', ')

/** Description of the 403 response of a non-public access. */
const forbiddenDescription = (access: Exclude<Access, 'public' | 'pending'>): string => {
  if (access === 'session') return 'Mot de passe provisoire à changer (`PASSWORD_CHANGE_REQUIRED`)'
  if (access === 'own-cv') {
    return `Réservé au consultant lui-même et aux rôles qui lisent tous les CV : ${rolesOf('readAllCvs')} (\`FORBIDDEN\`, \`PASSWORD_CHANGE_REQUIRED\`)`
  }
  if (access === 'client-names') {
    return `Réservé aux consultants, ${rolesOf('manageClients')} (\`FORBIDDEN\`, \`PASSWORD_CHANGE_REQUIRED\`)`
  }
  return `Réservé aux ${rolesOf(access)} (\`FORBIDDEN\`, \`PASSWORD_CHANGE_REQUIRED\`)`
}

/** Adds the access responses of an operation: none when public, 401 otherwise, 403 for a restricted one. */
const withAccess = (access: Access, operation: Json): Json => {
  if (access === 'public') return { ...operation, security: [] }
  const responses: Json = {
    ...(operation.responses as Json),
    401: errorResponse('Session absente ou invalide (`AUTH_REQUIRED`, `INVALID_TOKEN`)'),
  }
  if (access !== 'pending') {
    responses[403] = errorResponse(forbiddenDescription(access))
  }
  return { ...operation, responses }
}

/** Access of the referential operations: reads for every session, writes for the referential writers. */
const referentialAccess = (path: string, method: string): Access =>
  path !== '/skills/to-review' && (method === 'get' || path === '/skills/resolve')
    ? 'session'
    : 'writeReferentials'

/** Applies `access` to every operation of the referential paths. */
const withReferentialAccess = (paths: Json): Json =>
  Object.fromEntries(
    Object.entries(paths).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(item as Record<string, Json>).map(([method, operation]) => [
          method,
          path === '/health'
            ? withAccess('public', operation)
            : withAccess(referentialAccess(path, method), operation),
        ]),
      ),
    ]),
  )

/** Path parameter of a personal link token. */
const tokenParam: Json = {
  name: 'token',
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: String.raw`^[\w-]{43}$` },
}
/** HTML page response. */
const html = (description: string): Json => ({
  description,
  content: { 'text/html': { schema: { type: 'string' } } },
})
/** PDF download response. */
const pdf: Json = {
  description: 'PDF en pièce jointe',
  content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
}
/** 204 response without body. */
const noContent: Json = { description: 'Fait, sans contenu' }
/** 404 response with its code. */
const missing = (code: string): Json => errorResponse(`\`${code}\``)
/** Unavailable personal link (expired, revoked or unknown). */
const unavailable = html('Lien expiré, révoqué ou inconnu')

/** Account, CV, version and share operations, each with its access. */
const domainPaths: Json = {
  '/auth/login': {
    post: withAccess('public', {
      tags: ['Session'],
      summary: 'Connexion',
      description:
        'Un compte inconnu, désactivé ou verrouillé répond la même erreur. Le verrou (5 échecs en 15 min) ne bloque que l’adresse cliente d’où viennent les échecs, pendant 15 min ; 20 essais par adresse et par quart d’heure, tous comptes confondus.',
      requestBody: { required: true, ...json(ref('LoginRequest')) },
      responses: {
        200: { description: 'Session ouverte', ...json(ref('Session')) },
        400: validation,
        401: errorResponse('`INVALID_CREDENTIALS`, `TEMPORARY_PASSWORD_EXPIRED`'),
        429: errorResponse('`TOO_MANY_REQUESTS`'),
      },
    }),
  },
  '/auth/me': {
    get: withAccess('pending', {
      tags: ['Session'],
      summary: 'Utilisateur connecté et ses droits',
      responses: { 200: { description: 'Utilisateur', ...json(ref('AuthUser')) } },
    }),
  },
  '/auth/me/password': {
    patch: withAccess('pending', {
      tags: ['Session'],
      summary: 'Change son mot de passe ; les autres sessions sont fermées',
      requestBody: { required: true, ...json(ref('PasswordChangeRequest')) },
      responses: {
        200: { description: 'Nouvelle session', ...json(ref('Session')) },
        400: errorResponse('`VALIDATION_ERROR`, `WEAK_PASSWORD`'),
      },
    }),
  },
  '/auth/logout': {
    post: withAccess('pending', {
      tags: ['Session'],
      summary: 'Déconnexion : ferme toutes les sessions du compte',
      responses: { 204: noContent },
    }),
  },
  '/users': {
    get: withAccess('manageAccounts', {
      tags: ['Comptes'],
      summary: 'Liste des comptes',
      responses: { 200: { description: 'Comptes', ...json(array(ref('Account'))) } },
    }),
    post: withAccess('manageAccounts', {
      tags: ['Comptes'],
      summary: 'Crée un compte et son mot de passe provisoire (affiché une seule fois)',
      description: `Les RH créent les comptes consultant ; les autres rôles sont donnés par les ${rolesOf('assignRoles')}.`,
      requestBody: { required: true, ...json(ref('AccountRequest')) },
      responses: {
        201: { description: 'Compte créé', ...json(ref('AccountCreated')) },
        400: validation,
        409: conflict(['USER_DUPLICATE']),
      },
    }),
  },
  '/users/permissions': {
    get: withAccess('manageAccounts', {
      tags: ['Comptes'],
      summary: 'Droits de chaque rôle, tels que le serveur les applique',
      responses: { 200: { description: 'Droits', ...json(array(ref('Right'))) } },
    }),
  },
  '/users/{id}': {
    patch: withAccess('manageAccounts', {
      tags: ['Comptes'],
      summary: 'Active, désactive un compte ou change ses rôles',
      description: `Les RH gèrent les comptes consultant ; les rôles ne sont changés que par les ${rolesOf('assignRoles')}. Personne ne change ses propres rôles ni ne se désactive. Désactiver un compte ferme ses sessions et, pour un consultant, désactive aussi sa fiche et révoque dans la même transaction les partages et destinataires encore actifs de ses versions : leurs liens répondent « n’est plus disponible ». Ses versions restent lisibles mais ne se créent, ne se modifient, ne se dupliquent ni ne se partagent plus (\`CONSULTANT_INACTIVE\`). Réactiver le compte réactive la fiche et rouvre l’écriture, mais pas les liens révoqués.`,
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('AccountUpdate')) },
      responses: {
        200: { description: 'Compte', ...json(ref('Account')) },
        400: validation,
        404: missing('USER_NOT_FOUND'),
        409: conflict(['USER_DUPLICATE']),
      },
    }),
  },
  '/users/{id}/reset-password': {
    post: withAccess('manageAccounts', {
      tags: ['Comptes'],
      summary:
        'Nouveau mot de passe provisoire (valable 72 h) ; les sessions du compte sont fermées',
      parameters: [idParam],
      responses: {
        200: { description: 'Compte', ...json(ref('AccountCreated')) },
        400: validation,
        404: missing('USER_NOT_FOUND'),
      },
    }),
  },
  '/consultants': {
    get: withAccess('readAllCvs', {
      tags: ['CV'],
      summary: 'Recherche des consultants (nom, prénom ou compétence)',
      description: `Les consultants désactivés n’y figurent pas, sauf avec \`include_inactive\` réservé aux ${rolesOf('manageAccounts')} (\`FORBIDDEN\` sinon).`,
      parameters: [
        query('q', { type: 'string' }, 'Recherche'),
        query('include_inactive', { type: 'boolean' }, 'Inclut les consultants désactivés'),
      ],
      responses: {
        200: { description: 'Consultants', ...json(array(ref('Consultant'))) },
        400: validation,
      },
    }),
  },
  '/consultants/cities': {
    get: withAccess('session', {
      tags: ['CV'],
      summary: 'Villes déjà saisies, proposées à la saisie',
      responses: {
        200: { description: 'Villes, sans doublon', ...json(array({ type: 'string' })) },
      },
    }),
  },
  '/consultants/{id}/city': {
    put: withAccess('own-cv', {
      tags: ['CV'],
      summary: 'Ville du consultant',
      description: `Réservé au consultant lui-même et aux ${rolesOf('editAnyMasterCv')}. La ville n’est pas sur le CV, dont la date ne change pas ; une valeur vide l’efface.`,
      parameters: [idParam],
      requestBody: {
        required: true,
        ...json({
          type: 'object',
          required: ['city'],
          properties: { city: nullable({ type: 'string', maxLength: 100 }) },
        }),
      },
      responses: {
        200: {
          description: 'Ville enregistrée',
          ...json({ type: 'object', properties: { city: nullable({ type: 'string' }) } }),
        },
        400: validation,
        404: missing('CONSULTANT_NOT_FOUND'),
      },
    }),
  },
  '/consultants/{id}/cv': {
    get: withAccess('own-cv', {
      tags: ['CV'],
      summary: 'CV maître',
      parameters: [idParam],
      responses: {
        200: { description: 'CV maître', ...json(ref('MasterCv')) },
        400: validation,
        404: missing('CONSULTANT_NOT_FOUND'),
      },
    }),
    put: withAccess('own-cv', {
      tags: ['CV'],
      summary: 'Remplace le CV maître',
      description: `Réservé au consultant lui-même et aux ${rolesOf('editAnyMasterCv')}. \`updated_at\` est celui du CV lu : si le CV a été modifié depuis, rien n’est enregistré (\`CV_CONFLICT\`).`,
      parameters: [idParam],
      requestBody: {
        required: true,
        ...json({
          allOf: [
            ref('MasterCvInput'),
            { type: 'object', required: ['updated_at'], properties: { updated_at: date } },
          ],
        }),
      },
      responses: {
        200: { description: 'CV enregistré', ...json(ref('MasterCv')) },
        400: errorResponse('`VALIDATION_ERROR`, `CV_SECTOR_UNKNOWN`'),
        404: missing('CONSULTANT_NOT_FOUND'),
        409: conflict(['CV_CONFLICT', 'SKILL_DISABLED']),
      },
    }),
  },
  '/consultants/{id}/cv/pdf': {
    get: withAccess('own-cv', {
      tags: ['CV'],
      summary: 'PDF du CV maître',
      description: 'Sans coordonnées d’ingénieur d’affaires ni mention de confidentialité.',
      parameters: [idParam],
      responses: { 200: pdf, 404: missing('CONSULTANT_NOT_FOUND') },
    }),
  },
  '/consultants/{id}/cv/preview': {
    get: withAccess('own-cv', {
      tags: ['CV'],
      summary: 'Rendu HTML du CV maître',
      parameters: [idParam],
      responses: { 200: html('Page du CV'), 404: missing('CONSULTANT_NOT_FOUND') },
    }),
  },
  '/consultants/{id}/cv/confirm': {
    post: withAccess('own-cv', {
      tags: ['CV'],
      summary: 'Déclare le CV maître encore à jour',
      description: `Réservé au consultant lui-même et aux ${rolesOf('editAnyMasterCv')}. Ne change ni le CV, ni sa date de modification, ni l’écart de ses versions. \`updated_at\` est celui du CV lu : si le CV a été modifié depuis, rien n’est confirmé (\`CV_CONFLICT\`).`,
      parameters: [idParam],
      requestBody: {
        required: true,
        ...json({ type: 'object', required: ['updated_at'], properties: { updated_at: date } }),
      },
      responses: {
        200: {
          description: 'Date de la confirmation',
          ...json({ type: 'object', properties: { confirmed_at: date } }),
        },
        400: errorResponse('`VALIDATION_ERROR`'),
        404: missing('CONSULTANT_NOT_FOUND'),
        409: conflict(['CV_CONFLICT']),
      },
    }),
  },
  '/settings': {
    get: withAccess('session', {
      tags: ['Réglages'],
      summary: 'Réglages de l’application',
      responses: { 200: { description: 'Réglages', ...json(ref('Settings')) } },
    }),
    patch: withAccess('manageSettings', {
      tags: ['Réglages'],
      summary: 'Change un ou plusieurs réglages',
      requestBody: { required: true, ...json(ref('Settings')) },
      responses: {
        200: { description: 'Réglages', ...json(ref('Settings')) },
        400: validation,
      },
    }),
  },
  '/consultants/{id}/versions': {
    get: withAccess('own-cv', {
      tags: ['Versions'],
      summary: 'Versions commerciales, sans leur contenu',
      parameters: [idParam],
      responses: {
        200: { description: 'Versions', ...json(array(ref('VersionSummary'))) },
        404: missing('CONSULTANT_NOT_FOUND'),
      },
    }),
    post: withAccess('writeVersions', {
      tags: ['Versions'],
      summary: 'Crée une version, instantané du CV maître',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('VersionCreate')) },
      responses: {
        201: { description: 'Version', ...json(ref('Version')) },
        400: errorResponse('`VALIDATION_ERROR`, `VERSION_INVALID_REFERENCE`'),
        404: missing('CONSULTANT_NOT_FOUND'),
        409: conflict(['CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/versions': {
    get: withAccess('writeVersions', {
      tags: ['Versions'],
      summary:
        'Versions non archivées de tous les consultants actifs, la dernière modifiée d’abord',
      description:
        '`gaps` compte les écarts avec le CV maître qu’un brouillon ou une version prête doit encore reprendre ou garder ; il vaut 0 pour une version envoyée, figée. Avec `gaps=false`, il est absent et les CV maîtres ne sont pas lus : pour une liste qui ne montre pas les écarts.',
      parameters: [query('gaps', { type: 'boolean' }, 'Compte les écarts (vrai par défaut)')],
      responses: {
        200: { description: 'Versions', ...json(array(ref('OwnedVersion'))) },
        400: validation,
      },
    }),
  },
  '/versions/{id}': {
    get: withAccess('own-cv', {
      tags: ['Versions'],
      summary: 'Version, et son écart avec le CV maître (`outdated`)',
      parameters: [idParam],
      responses: {
        200: { description: 'Version', ...json(ref('Version')) },
        404: missing('VERSION_NOT_FOUND'),
      },
    }),
    patch: withAccess('writeVersions', {
      tags: ['Versions'],
      summary: 'Modifie le nom, le client, le statut, le contenu ou la mise en page',
      description:
        'Une version envoyée ou archivée ne se modifie plus : le client garde ce qu’il a reçu, et on la duplique pour corriger. Toute requête qui contient `content`, `layout` ou `settled_gaps`, ou qui change le client, est refusée en entier (`VERSION_LOCKED`), même si les valeurs sont identiques. Un nouveau client doit exister et ne pas être archivé (`VERSION_INVALID_REFERENCE`). Une version envoyée accepte son nom et le passage à « Archivée » ; une version archivée n’accepte que son nom. Ni l’une ni l’autre ne revient en « Brouillon » ou « Prête », et une version archivée ne repasse pas en « Envoyée ». Passer une version en « Archivée » révoque, dans la même transaction, ses partages et ses destinataires encore actifs : leurs liens répondent « n’est plus disponible ».',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('VersionUpdate')) },
      responses: {
        200: { description: 'Version', ...json(ref('Version')) },
        400: errorResponse('`VALIDATION_ERROR`, `VERSION_INVALID_REFERENCE`'),
        404: missing('VERSION_NOT_FOUND'),
        409: conflict(['VERSION_LOCKED', 'CONSULTANT_INACTIVE']),
      },
    }),
    delete: withAccess('writeVersions', {
      tags: ['Versions'],
      summary: 'Supprime définitivement une version archivée',
      description:
        'Efface aussi ses partages, leurs destinataires et l’historique des consultations. Une version qui n’est pas archivée est refusée (`VERSION_NOT_ARCHIVED`).',
      parameters: [idParam],
      responses: {
        204: noContent,
        404: missing('VERSION_NOT_FOUND'),
        409: conflict(['VERSION_NOT_ARCHIVED', 'CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/versions/{id}/duplicate': {
    post: withAccess('writeVersions', {
      tags: ['Versions'],
      summary: 'Duplique une version en brouillon, avec ses écarts non tranchés',
      parameters: [idParam],
      requestBody: { required: false, ...json(ref('VersionCopy')) },
      responses: {
        201: { description: 'Copie', ...json(ref('Version')) },
        400: errorResponse('`VALIDATION_ERROR`, `VERSION_INVALID_REFERENCE`'),
        404: missing('VERSION_NOT_FOUND'),
        409: conflict(['CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/versions/{id}/diff': {
    get: withAccess('own-cv', {
      tags: ['Versions'],
      summary: 'Écarts de la version avec le CV maître, rubrique par rubrique',
      description:
        'Ce que le CV maître a changé depuis la dernière comparaison et que la version n’a pas encore repris ni gardé : « added » = le maître l’a ajouté, ou a modifié un élément que la version n’a pas (refusé ou retiré), « removed » = il ne l’a plus et la version l’a encore, « modified » = il l’a changé, avec `before` (version) et `after` (maître). Un texte réécrit dans la version, le masquage, l’ordre et la mise en page ne sont pas des écarts. Liste vide : la version est à jour. Rien n’est écrit.',
      parameters: [idParam],
      responses: {
        200: { description: 'Écarts', ...json(ref('VersionDiff')) },
        404: missing('VERSION_NOT_FOUND'),
      },
    }),
  },
  '/versions/{id}/resync': {
    post: withAccess('writeVersions', {
      tags: ['Versions'],
      summary: 'Reprend des écarts du CV maître dans la version, sans l’enregistrer',
      description:
        'Renvoie le contenu et la mise en page une fois les écarts de `take` repris ; **rien n’est écrit** : on enregistre avec `PATCH /versions/{id}`, ces écarts dans `settled_gaps`. Part de `content` et `layout` s’ils sont donnés (saisie en cours), sinon de la version enregistrée. Seuls les champs changés dans le CV maître sont repris ; l’ordre, le masquage et les autres textes de la version ne bougent pas. Un écart qui n’existe plus est refusé (`VERSION_GAP_CHANGED`), comme une version envoyée ou archivée (`VERSION_LOCKED`) : on la duplique.',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ResyncRequest')) },
      responses: {
        200: {
          description: 'Contenu et mise en page à enregistrer',
          ...json(ref('ResyncedDraft')),
        },
        400: validation,
        404: missing('VERSION_NOT_FOUND'),
        409: conflict(['VERSION_GAP_CHANGED', 'VERSION_LOCKED', 'CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/versions/{id}/preview': {
    get: withAccess('own-cv', {
      tags: ['Versions'],
      summary: 'Rendu HTML de la version',
      parameters: [idParam],
      responses: { 200: html('Page du CV'), 404: missing('VERSION_NOT_FOUND') },
    }),
    post: withAccess('own-cv', {
      tags: ['Versions'],
      summary: 'Rendu HTML d’une version avec des modifications non enregistrées',
      description:
        'Corps : `content` et/ou `layout`, validés comme à l’enregistrement ; ce qui manque vient de la version enregistrée. N’écrit rien. La catégorie des compétences est celle de la version enregistrée ou du CV maître. Une version envoyée ou archivée, ou d’un consultant désactivé, ne change plus : sa page est celle de ses valeurs enregistrées.',
      parameters: [idParam],
      requestBody: {
        required: true,
        ...json({
          type: 'object',
          properties: { content: ref('CvContent'), layout: ref('CvLayout') },
        }),
      },
      responses: {
        200: html('Page du CV tel qu’il serait une fois enregistré, sans ses polices'),
        400: validation,
        404: missing('VERSION_NOT_FOUND'),
      },
    }),
  },
  '/versions/{id}/pdf': {
    get: withAccess('own-cv', {
      tags: ['Versions'],
      summary: 'PDF de la version',
      parameters: [idParam],
      responses: { 200: pdf, 404: missing('VERSION_NOT_FOUND') },
    }),
  },
  '/versions/{id}/shares': {
    get: withAccess('own-cv', {
      tags: ['Partages'],
      summary: 'Partages de la version, destinataires et consultations',
      parameters: [idParam],
      responses: {
        200: { description: 'Partages', ...json(array(ref('Share'))) },
        404: missing('VERSION_NOT_FOUND'),
      },
    }),
    post: withAccess('writeVersions', {
      tags: ['Partages'],
      summary:
        'Partage la version : un lien et un mot de passe par destinataire, affichés une seule fois',
      description:
        'Une version envoyée se partage encore à d’autres destinataires ; une version archivée ne se partage plus (`VERSION_LOCKED`). Les versions d’un consultant désactivé ne se partagent plus (`CONSULTANT_INACTIVE`).',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ShareRequest')) },
      responses: {
        201: { description: 'Liens créés', ...json(ref('IssuedShare')) },
        400: validation,
        404: missing('VERSION_NOT_FOUND'),
        409: conflict(['VERSION_LOCKED', 'CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/shares': {
    get: withAccess('own-cv', {
      tags: ['Partages'],
      summary: 'Partages de toutes les versions, les plus récents d’abord',
      description:
        'Un consultant n’y trouve que les partages de son CV. Les partages expirés ou révoqués sont laissés de côté, sauf demande.',
      parameters: [
        query('q', { type: 'string' }, 'Consultant, version, client ou destinataire'),
        query('consultant_id', { type: 'string', format: 'uuid' }, 'Partages de ce consultant'),
        query(
          'client_id',
          { type: 'string', format: 'uuid' },
          'Partages des versions de ce client',
        ),
        query('include_ended', { type: 'boolean' }, 'Inclut les partages expirés ou révoqués'),
        query(
          'limit',
          { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE },
          'Partages par page',
        ),
        query('offset', { type: 'integer', minimum: 0, default: 0 }, 'Partages à passer'),
      ],
      responses: {
        200: { description: 'Page de partages', ...json(ref('SharePage')) },
        400: validation,
      },
    }),
  },
  '/shares/{id}': {
    patch: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Change la date de fin d’un partage actif',
      description: `La fin reste après maintenant et dans ${MAX_SHARE_DAYS} jours au plus. Les liens et les mots de passe ne changent pas.`,
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ShareExpiryRequest')) },
      responses: {
        200: { description: 'Partage', ...json(ref('Share')) },
        400: validation,
        404: missing('SHARE_NOT_FOUND'),
        409: conflict(['SHARE_ENDED', 'VERSION_LOCKED', 'CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/shares/{id}/recipients': {
    post: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Ajoute des destinataires à un partage actif, jusqu’à la même date que les autres',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ShareRecipientsRequest')) },
      responses: {
        201: { description: 'Liens créés', ...json(ref('IssuedShare')) },
        400: validation,
        404: missing('SHARE_NOT_FOUND'),
        409: conflict(['SHARE_ENDED', 'SHARE_FULL', 'VERSION_LOCKED', 'CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/shares/locked': {
    get: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Liens bloqués par des mots de passe faux depuis moins de 24 heures',
      description:
        'Un destinataire par ligne, tant que son partage est ouvert. Le blocage n’est plus listé si la personne réessaie une fois le délai passé.',
      responses: { 200: { description: 'Liens bloqués', ...json(array(ref('LockedLink'))) } },
    }),
  },
  '/access-requests': {
    get: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Demandes d’accès en attente, les plus anciennes d’abord',
      responses: { 200: { description: 'Demandes', ...json(array(ref('AccessRequest'))) } },
    }),
  },
  '/access-requests/{id}/accept': {
    post: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Accepte une demande : un lien et un mot de passe, affichés une seule fois',
      description:
        'Sans durée, la personne rejoint le partage d’où vient la demande, jusqu’à la même date. Avec une durée, elle reçoit un nouveau partage de la même version, possible même si le premier est terminé.',
      parameters: [idParam],
      requestBody: {
        required: false,
        ...json({
          type: 'object',
          properties: {
            expires_in_days: { type: 'integer', minimum: 1, maximum: MAX_SHARE_DAYS },
          },
        }),
      },
      responses: {
        201: { description: 'Lien créé', ...json(ref('IssuedShare')) },
        400: validation,
        404: missing('ACCESS_REQUEST_NOT_FOUND'),
        409: conflict(['SHARE_ENDED', 'SHARE_FULL', 'VERSION_LOCKED', 'CONSULTANT_INACTIVE']),
      },
    }),
  },
  '/access-requests/{id}/refuse': {
    post: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Refuse une demande et efface le nom, l’e-mail et la société de la personne',
      parameters: [idParam],
      responses: { 204: noContent, 404: missing('ACCESS_REQUEST_NOT_FOUND') },
    }),
  },
  '/shares/{id}/revoke': {
    post: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Révoque un partage pour tous ses destinataires',
      parameters: [idParam],
      responses: { 204: noContent, 404: missing('SHARE_NOT_FOUND') },
    }),
  },
  '/share-recipients/{id}/revoke': {
    post: withAccess('writeVersions', {
      tags: ['Partages'],
      summary: 'Révoque le lien d’un destinataire',
      parameters: [idParam],
      responses: { 204: noContent, 404: missing('SHARE_RECIPIENT_NOT_FOUND') },
    }),
  },
  '/p/{token}': {
    get: withAccess('public', {
      tags: ['Page publique'],
      summary: 'Page du CV partagé, ou formulaire du mot de passe',
      parameters: [tokenParam],
      responses: { 200: html('CV ou formulaire du mot de passe'), 404: unavailable },
    }),
    post: withAccess('public', {
      tags: ['Page publique'],
      summary: 'Saisie du mot de passe ; ouvre l’accès de cet appareil (cookie)',
      description:
        '5 essais, puis 15 min de blocage ; 60 requêtes par adresse et par quart d’heure.',
      parameters: [tokenParam],
      requestBody: {
        required: true,
        content: {
          'application/x-www-form-urlencoded': {
            schema: { type: 'object', properties: { password: { type: 'string' } } },
          },
        },
      },
      responses: {
        303: { description: 'Mot de passe correct : retour à la page du CV' },
        401: html('Mot de passe incorrect'),
        404: unavailable,
        429: html('Trop d’essais depuis cette adresse : lien bloqué 15 min pour elle seule'),
      },
    }),
  },
  '/p/{token}/access-request': {
    get: withAccess('public', {
      tags: ['Page publique'],
      summary: 'Formulaire de demande d’accès, depuis un lien valide ou expiré',
      parameters: [tokenParam],
      responses: { 200: html('Formulaire, ou confirmation après l’envoi'), 404: unavailable },
    }),
    post: withAccess('public', {
      tags: ['Page publique'],
      summary: 'Envoie une demande d’accès',
      description:
        'Un même e-mail ne compte qu’une demande en attente par partage, et un partage en garde au plus cinq.',
      parameters: [tokenParam],
      requestBody: {
        required: true,
        content: {
          'application/x-www-form-urlencoded': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'company'],
              properties: {
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                company: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        303: { description: 'Demande enregistrée : page de confirmation' },
        400: html('Formulaire avec ses erreurs'),
        404: unavailable,
        429: html('Trop de demandes en attente sur ce partage, ou depuis cette adresse'),
      },
    }),
  },
  '/p/{token}/pdf': {
    get: withAccess('public', {
      tags: ['Page publique'],
      summary: 'PDF du CV partagé, si le partage l’autorise',
      parameters: [tokenParam],
      responses: {
        200: pdf,
        403: html('Appareil sans accès, ou téléchargement non autorisé'),
        404: unavailable,
      },
    }),
  },
  '/clients': {
    get: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Liste des clients, par nom',
      description:
        'Les clients archivés n’y figurent pas, sauf avec `include_archived`. `mine` ne garde que les clients dont le compte connecté est le responsable d’affaires.',
      parameters: [
        query('q', { type: 'string' }, 'Recherche dans la raison sociale, le secteur et le SIRET'),
        query('sector_id', uuid, 'Secteur du client'),
        query('mine', { type: 'boolean' }, 'Mes clients uniquement'),
        query('include_archived', { type: 'boolean' }, 'Inclut les clients archivés'),
        query(
          'limit',
          { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE },
          'Nombre de clients par page',
        ),
        query('offset', { type: 'integer', minimum: 0, default: 0 }, 'Clients à passer'),
      ],
      responses: {
        200: { description: 'Une page de clients', ...json(ref('ClientPage')) },
        400: validation,
      },
    }),
    post: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Crée un client',
      description: `Le compte connecté en devient le responsable d’affaires, sauf \`owner_id\` : un compte actif de ${rolesOf('manageClients')}. Le secteur doit exister dans le référentiel, actif et non fusionné.`,
      requestBody: { required: true, ...json(ref('ClientInput')) },
      responses: {
        201: { description: 'Client', ...json(ref('Client')) },
        400: errorResponse('Entrée invalide (`VALIDATION_ERROR`, `CLIENT_INVALID_REFERENCE`)'),
        409: conflict(['CLIENT_DUPLICATE']),
      },
    }),
  },
  '/clients/owners': {
    get: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Comptes qui peuvent être responsables d’affaires',
      responses: { 200: { description: 'Comptes', ...json(array(ref('ClientOwner'))) } },
    }),
  },
  '/clients/names': {
    get: withAccess('client-names', {
      tags: ['Clients'],
      summary: 'Noms des clients actifs, pour ajouter une mission à son CV',
      responses: {
        200: {
          description: 'Clients',
          ...json(
            array({
              type: 'object',
              properties: {
                id: uuid,
                name: { type: 'string' },
                cv_name: {
                  ...nullable({ type: 'string' }),
                  description: 'Nom ou libellé écrit sur les CV ; vide s’il n’est jamais mentionné',
                },
              },
            }),
          ),
        },
      },
    }),
  },
  '/clients/{id}': {
    get: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Fiche d’un client et de ses contacts',
      description: 'Un client archivé reste lisible.',
      parameters: [idParam],
      responses: {
        200: { description: 'Client', ...json(ref('Client')) },
        400: validation,
        404: missing('CLIENT_NOT_FOUND'),
      },
    }),
    patch: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Modifie la fiche d’un client',
      description:
        'Un champ à `null` est effacé, sauf la raison sociale et le responsable d’affaires. Un client archivé ne se modifie plus (`CLIENT_ARCHIVED`) : on le restaure d’abord.',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ClientUpdate')) },
      responses: {
        200: { description: 'Client', ...json(ref('Client')) },
        400: errorResponse('Entrée invalide (`VALIDATION_ERROR`, `CLIENT_INVALID_REFERENCE`)'),
        404: missing('CLIENT_NOT_FOUND'),
        409: conflict(['CLIENT_DUPLICATE', 'CLIENT_ARCHIVED']),
      },
    }),
  },
  '/clients/{id}/archive': {
    post: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Archive un client',
      description:
        'Un client ne se supprime pas : archivé, il quitte la liste et sa fiche ne se modifie plus, mais son nom et son SIRET restent réservés. Sans effet s’il est déjà archivé.',
      parameters: [idParam],
      responses: {
        200: { description: 'Client', ...json(ref('Client')) },
        400: validation,
        404: missing('CLIENT_NOT_FOUND'),
      },
    }),
  },
  '/clients/{id}/restore': {
    post: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Restaure un client archivé',
      description: 'Sans effet s’il n’est pas archivé.',
      parameters: [idParam],
      responses: {
        200: { description: 'Client', ...json(ref('Client')) },
        400: validation,
        404: missing('CLIENT_NOT_FOUND'),
      },
    }),
  },
  '/clients/{id}/contacts': {
    post: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Ajoute un contact à un client',
      description:
        'Les contacts sont des données personnelles : ils sont supprimés avec leur fiche.',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ClientContactInput')) },
      responses: {
        201: { description: 'Contact', ...json(ref('ClientContact')) },
        400: validation,
        404: missing('CLIENT_NOT_FOUND'),
        409: conflict(['CLIENT_ARCHIVED']),
      },
    }),
  },
  '/clients/{id}/contacts/{contactId}': {
    patch: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Modifie un contact',
      parameters: [idParam, contactIdParam],
      requestBody: { required: true, ...json(ref('ClientContactUpdate')) },
      responses: {
        200: { description: 'Contact', ...json(ref('ClientContact')) },
        400: validation,
        404: errorResponse('`CLIENT_NOT_FOUND`, `CLIENT_CONTACT_NOT_FOUND`'),
        409: conflict(['CLIENT_ARCHIVED']),
      },
    }),
    delete: withAccess('manageClients', {
      tags: ['Clients'],
      summary: 'Supprime un contact',
      parameters: [idParam, contactIdParam],
      responses: {
        204: noContent,
        400: validation,
        404: errorResponse('`CLIENT_NOT_FOUND`, `CLIENT_CONTACT_NOT_FOUND`'),
        409: conflict(['CLIENT_ARCHIVED']),
      },
    }),
  },
  '/projects': {
    get: withAccess('manageProjects', {
      tags: ['Projets'],
      summary: 'Liste des projets, du plus récent au plus ancien',
      parameters: [
        query('q', { type: 'string' }, 'Recherche dans le projet, sa description et son client'),
        query('client_id', uuid, 'Client du projet'),
        query('skill_id', uuid, 'Compétence du contexte technique'),
        query('status', periodStatus, 'État du projet à ce jour'),
        query('mine', { type: 'boolean' }, 'Projets des clients que suit le compte connecté'),
        query(
          'limit',
          { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE },
          'Nombre de projets par page',
        ),
        query('offset', { type: 'integer', minimum: 0, default: 0 }, 'Projets à passer'),
      ],
      responses: {
        200: { description: 'Une page de projets', ...json(ref('ProjectPage')) },
        400: validation,
      },
    }),
    post: withAccess('manageProjects', {
      tags: ['Projets'],
      summary: 'Crée un projet chez un client',
      requestBody: { required: true, ...json(ref('ProjectInput')) },
      responses: {
        201: { description: 'Projet', ...json(ref('Project')) },
        400: errorResponse('Entrée invalide (`VALIDATION_ERROR`, `PROJECT_INVALID_REFERENCE`)'),
        409: conflict(['PROJECT_DUPLICATE', 'SKILL_DISABLED']),
      },
    }),
  },
  '/projects/skills': {
    get: withAccess('manageProjects', {
      tags: ['Projets'],
      summary: 'Compétences citées par au moins un projet',
      responses: { 200: { description: 'Compétences', ...json(array(ref('SkillOption'))) } },
    }),
  },
  '/projects/{id}': {
    get: withAccess('manageProjects', {
      tags: ['Projets'],
      summary: 'Fiche d’un projet et de ses missions',
      parameters: [idParam],
      responses: {
        200: { description: 'Projet', ...json(ref('Project')) },
        400: validation,
        404: missing('PROJECT_NOT_FOUND'),
      },
    }),
    patch: withAccess('manageProjects', {
      tags: ['Projets'],
      summary: 'Modifie un projet',
      description: 'Le client d’un projet ne change pas.',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('ProjectUpdate')) },
      responses: {
        200: { description: 'Projet', ...json(ref('Project')) },
        400: validation,
        404: missing('PROJECT_NOT_FOUND'),
        409: conflict(['PROJECT_DUPLICATE', 'SKILL_DISABLED']),
      },
    }),
    delete: withAccess('manageProjects', {
      tags: ['Projets'],
      summary: 'Supprime un projet sans mission',
      parameters: [idParam],
      responses: {
        204: noContent,
        400: validation,
        404: missing('PROJECT_NOT_FOUND'),
        409: conflict(['PROJECT_NOT_EMPTY']),
      },
    }),
  },
  '/projects/{id}/missions': {
    post: withAccess('manageProjects', {
      tags: ['Missions'],
      summary: 'Affecte un consultant à un projet',
      description:
        'Crée la mission du consultant et renvoie la fiche du projet. Le consultant doit être actif ; il peut avoir plusieurs missions en même temps.',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('MissionInput')) },
      responses: {
        201: { description: 'Fiche du projet', ...json(ref('Project')) },
        400: errorResponse('Entrée invalide (`VALIDATION_ERROR`, `MISSION_INVALID_REFERENCE`)'),
        404: missing('PROJECT_NOT_FOUND'),
        409: conflict(['MISSION_DUPLICATE']),
      },
    }),
  },
  '/missions': {
    get: withAccess('readMissions', {
      tags: ['Missions'],
      summary: 'Consultants actifs et leurs missions qui ne sont pas terminées',
      responses: { 200: { description: 'Missions', ...json(ref('MissionOverview')) } },
    }),
  },
  '/missions/declared': {
    get: withAccess('manageProjects', {
      tags: ['Missions'],
      summary: 'Missions en cours ajoutées par les consultants, à créer ou à ignorer',
      responses: { 200: { description: 'Missions', ...json(array(ref('DeclaredMission'))) } },
    }),
  },
  '/missions/declared/{id}': {
    patch: withAccess('manageProjects', {
      tags: ['Missions'],
      summary: 'Ignore une mission ajoutée par un consultant, ou la propose de nouveau',
      description: 'Elle reste sur le CV du consultant, dont la date ne change pas.',
      parameters: [idParam],
      requestBody: {
        required: true,
        ...json({
          type: 'object',
          required: ['dismissed'],
          properties: { dismissed: { type: 'boolean' } },
        }),
      },
      responses: {
        204: { description: 'Décision enregistrée' },
        400: validation,
        404: missing('MISSION_NOT_FOUND'),
      },
    }),
  },
  '/missions/declared/{id}/mission': {
    post: withAccess('manageProjects', {
      tags: ['Missions'],
      summary: 'Crée la mission ajoutée par un consultant',
      description:
        'Crée aussi le client et le projet s’ils manquent, tout ou rien. La mission remplace celle du consultant sur son CV et en garde les textes, les compétences et la place.',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('DeclaredMissionInput')) },
      responses: {
        201: { description: 'Fiche du projet', ...json(ref('Project')) },
        400: errorResponse(
          'Entrée invalide (`VALIDATION_ERROR`, `PROJECT_INVALID_REFERENCE`, `MISSION_INVALID_REFERENCE`)',
        ),
        404: missing('MISSION_NOT_FOUND'),
        409: conflict(['CLIENT_DUPLICATE', 'PROJECT_DUPLICATE', 'MISSION_DUPLICATE']),
      },
    }),
  },
  '/missions/{id}': {
    patch: withAccess('manageProjects', {
      tags: ['Missions'],
      summary: 'Modifie le rôle, le taux ou les dates d’une mission',
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('MissionUpdate')) },
      responses: {
        200: { description: 'Fiche du projet', ...json(ref('Project')) },
        400: validation,
        404: missing('MISSION_NOT_FOUND'),
        409: conflict(['MISSION_DUPLICATE']),
      },
    }),
    delete: withAccess('manageProjects', {
      tags: ['Missions'],
      summary: 'Supprime une mission',
      description: 'Ce que le consultant y a complété est supprimé avec elle.',
      parameters: [idParam],
      responses: {
        200: { description: 'Fiche du projet', ...json(ref('Project')) },
        400: validation,
        404: missing('MISSION_NOT_FOUND'),
      },
    }),
  },
}

/** Builds the OpenAPI 3 specification served at `/api-docs`. */
export const buildOpenApiSpec = (): Json => ({
  openapi: '3.0.3',
  info: {
    title: 'CViP API',
    version: '0.0.0',
    description:
      'Gestion des CV des consultants. Toute erreur renvoie `{ code, message, details? }`. Une écriture envoyée par un autre site répond 403 (`CROSS_SITE_REQUEST`). Toute route exige une session (cookie `cvip_session`, HttpOnly, posé par `/auth/login`), sauf `/health`, `/auth/login` et les pages publiques des liens personnels (`/p/{token}`) ; une route inconnue répond donc 401 sans session. Avec un mot de passe provisoire, seules les routes `/auth/me`, `/auth/me/password` et `/auth/logout` répondent.',
  },
  security: [{ sessionCookie: [] }],
  paths: {
    ...withReferentialAccess(
      Object.assign({}, ...REFERENTIALS.map(referentialPaths), extraPaths) as Json,
    ),
    ...domainPaths,
  },
  components: {
    schemas,
    securitySchemes: { sessionCookie: { type: 'apiKey', in: 'cookie', name: 'cvip_session' } },
  },
})
