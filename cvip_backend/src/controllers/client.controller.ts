/** HTTP handlers of the clients and of their contacts. */
import type { RequestHandler } from 'express'
import {
  getClientChange,
  getClientFilter,
  getClientInput,
  getContactChange,
  getContactId,
  getContactInput,
  toClientResponse,
} from '../mappers/client.mapper.ts'
import { getId, toResponse } from '../mappers/http.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { ClientService } from '../services/client.service.ts'

/** HTTP handlers of the clients and of their contacts. */
export interface ClientController {
  handleList: RequestHandler
  handleListOwners: RequestHandler
  handleListNames: RequestHandler
  handleGet: RequestHandler
  handleCreate: RequestHandler
  handleUpdate: RequestHandler
  handleArchive: RequestHandler
  handleRestore: RequestHandler
  handleAddContact: RequestHandler
  handleUpdateContact: RequestHandler
  handleRemoveContact: RequestHandler
}

/** Creates the HTTP handlers of the clients and of their contacts. */
export const createClientController = (service: ClientService): ClientController => ({
  handleList: async (req, res) => {
    const { items, total } = await service.list(currentUser(req), getClientFilter(req))
    res.json({ items: items.map(toResponse), total })
  },

  handleListOwners: async (req, res) => {
    res.json(await service.listOwners(currentUser(req)))
  },

  handleListNames: async (req, res) => {
    res.json((await service.listNames(currentUser(req))).map(toResponse))
  },

  handleGet: async (req, res) => {
    res.json(toClientResponse(await service.get(currentUser(req), getId(req))))
  },

  handleCreate: async (req, res) => {
    const client = await service.create(currentUser(req), getClientInput(req))
    res.status(201).json(toClientResponse(client))
  },

  handleUpdate: async (req, res) => {
    const client = await service.update(currentUser(req), getId(req), getClientChange(req))
    res.json(toClientResponse(client))
  },

  handleArchive: async (req, res) => {
    res.json(toClientResponse(await service.archive(currentUser(req), getId(req))))
  },

  handleRestore: async (req, res) => {
    res.json(toClientResponse(await service.restore(currentUser(req), getId(req))))
  },

  handleAddContact: async (req, res) => {
    const contact = await service.addContact(currentUser(req), getId(req), getContactInput(req))
    res.status(201).json(toResponse(contact))
  },

  handleUpdateContact: async (req, res) => {
    const contact = await service.updateContact(
      currentUser(req),
      getId(req),
      getContactId(req),
      getContactChange(req),
    )
    res.json(toResponse(contact))
  },

  handleRemoveContact: async (req, res) => {
    await service.removeContact(currentUser(req), getId(req), getContactId(req))
    res.status(204).end()
  },
})
