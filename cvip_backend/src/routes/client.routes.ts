/** Client routes: the list and sheet of the clients, their archiving and their contacts. */
import { Router } from 'express'
import { createClientController } from '../controllers/client.controller.ts'
import type { ClientService } from '../services/client.service.ts'

/** Client router; the service checks the `manageClients` capability, and lets a consultant read the names. */
export const createClientRouter = (service: ClientService): Router => {
  const controller = createClientController(service)
  return Router()
    .get('/', controller.handleList)
    .post('/', controller.handleCreate)
    .get('/owners', controller.handleListOwners)
    .get('/names', controller.handleListNames)
    .get('/:id', controller.handleGet)
    .patch('/:id', controller.handleUpdate)
    .post('/:id/archive', controller.handleArchive)
    .post('/:id/restore', controller.handleRestore)
    .post('/:id/contacts', controller.handleAddContact)
    .patch('/:id/contacts/:contactId', controller.handleUpdateContact)
    .delete('/:id/contacts/:contactId', controller.handleRemoveContact)
}
