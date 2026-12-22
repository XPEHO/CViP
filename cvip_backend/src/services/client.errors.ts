/** Business errors of the clients and of their contacts (independent of HTTP). */

/** No client with this identifier. */
export class ClientNotFoundError extends Error {}

/** No contact with this identifier at this client. */
export class ClientContactNotFoundError extends Error {}

/** The client is archived: it is still readable, but neither it nor its contacts change until it is restored. */
export class ClientArchivedError extends Error {}

/** Another client already has this name or this SIRET (archived or not). */
export class ClientDuplicateError extends Error {
  constructor(field: 'name' | 'siret') {
    super(
      field === 'siret'
        ? 'Un client porte déjà ce SIRET (il est peut-être archivé).'
        : 'Un client porte déjà ce nom (il est peut-être archivé).',
    )
  }
}

/** The rule `anonymized` needs a label to show instead of the name of the client. */
export class ClientLabelRequiredError extends Error {
  constructor() {
    super('Un libellé est obligatoire pour anonymiser le client sur les CV.')
  }
}

/** The sector or the business owner chosen cannot be used (unknown, disabled, merged, or not allowed to follow clients). */
export class ClientInvalidReferenceError extends Error {
  constructor(field: 'sector_id' | 'owner_id') {
    super(
      field === 'sector_id'
        ? 'Ce secteur est inconnu ou n’est plus utilisable.'
        : 'Ce responsable d’affaires doit être un compte actif autorisé à gérer les clients.',
    )
  }
}
