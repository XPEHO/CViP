/** HTTP handlers of the shares and of the access requests (internal interface). */
import type { RequestHandler } from 'express'
import { getId } from '../mappers/http.mapper.ts'
import {
  getAcceptance,
  getNewRecipients,
  getShareExpiry,
  getShareFilter,
  getShareRequest,
  toAccessRequestResponse,
  toIssuedShareResponse,
  toListedShareResponse,
  toLockedLinkResponse,
  toShareResponse,
} from '../mappers/share.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { ShareService } from '../services/share.service.ts'

/** HTTP handlers of the shares. */
export interface ShareController {
  handleList: RequestHandler
  handleListByVersion: RequestHandler
  handleCreate: RequestHandler
  handleSetExpiry: RequestHandler
  handleAddRecipients: RequestHandler
  handleRevoke: RequestHandler
  handleRevokeRecipient: RequestHandler
  handleListLocked: RequestHandler
  handleListRequests: RequestHandler
  handleAcceptRequest: RequestHandler
  handleRefuseRequest: RequestHandler
}

// Tokens and passwords are returned once, by the three handlers that create links; the commercial passes them
// on, no e-mail is sent.
/** Creates the HTTP handlers of the shares. */
export const createShareController = (service: ShareService): ShareController => ({
  handleList: async (req, res) => {
    const { items, total } = await service.list(currentUser(req), getShareFilter(req))
    res.json({ items: items.map(toListedShareResponse), total })
  },

  handleListByVersion: async (req, res) => {
    res.json((await service.listByVersion(currentUser(req), getId(req))).map(toShareResponse))
  },

  handleCreate: async (req, res) => {
    const share = await service.create(currentUser(req), getId(req), getShareRequest(req))
    res.status(201).json(toIssuedShareResponse(share))
  },

  handleSetExpiry: async (req, res) => {
    const share = await service.setExpiry(currentUser(req), getId(req), getShareExpiry(req))
    res.json(toShareResponse(share))
  },

  handleAddRecipients: async (req, res) => {
    const share = await service.addRecipients(currentUser(req), getId(req), getNewRecipients(req))
    res.status(201).json(toIssuedShareResponse(share))
  },

  handleRevoke: async (req, res) => {
    await service.revoke(currentUser(req), getId(req))
    res.status(204).end()
  },

  handleRevokeRecipient: async (req, res) => {
    await service.revokeRecipient(currentUser(req), getId(req))
    res.status(204).end()
  },

  handleListLocked: async (req, res) => {
    res.json((await service.listLocked(currentUser(req))).map(toLockedLinkResponse))
  },

  handleListRequests: async (req, res) => {
    res.json((await service.listRequests(currentUser(req))).map(toAccessRequestResponse))
  },

  handleAcceptRequest: async (req, res) => {
    const share = await service.acceptRequest(currentUser(req), getId(req), getAcceptance(req))
    res.status(201).json(toIssuedShareResponse(share))
  },

  handleRefuseRequest: async (req, res) => {
    await service.refuseRequest(currentUser(req), getId(req))
    res.status(204).end()
  },
})
