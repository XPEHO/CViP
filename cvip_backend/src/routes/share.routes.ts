/** Routes of the shares and access requests, and the public pages of the personal links. */
import express, { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createPublicShareController } from '../controllers/public-share.controller.ts'
import { createShareController } from '../controllers/share.controller.ts'
import type { ShareService } from '../services/share.service.ts'

/** Routers of the shares: internal (rights checked by the service) and public pages. */
export const createShareRouters = (service: ShareService) => {
  const controller = createShareController(service)
  const publicController = createPublicShareController(service)

  /** Internal router of the shares. */
  const shareRouter = Router()
    .get('/shares', controller.handleList)
    .get('/shares/locked', controller.handleListLocked)
    .patch('/shares/:id', controller.handleSetExpiry)
    .post('/shares/:id/recipients', controller.handleAddRecipients)
    .post('/shares/:id/revoke', controller.handleRevoke)
    .post('/share-recipients/:id/revoke', controller.handleRevokeRecipient)
    .get('/versions/:id/shares', controller.handleListByVersion)
    .post('/versions/:id/shares', controller.handleCreate)
    .get('/access-requests', controller.handleListRequests)
    .post('/access-requests/:id/accept', controller.handleAcceptRequest)
    .post('/access-requests/:id/refuse', controller.handleRefuseRequest)

  /** Limits the requests on the shared pages per client address (password guessing, scraping). */
  const publicRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: publicController.handleTooManyRequests,
  })

  const form = express.urlencoded({ extended: false, limit: '4kb' })

  /** Public router of the personal links (`/p/:token`), isolated from the internal interface. */
  const publicShareRouter = Router()
    .use(publicRateLimiter)
    .get('/:token', publicController.handleShow)
    .post('/:token', form, publicController.handleUnlock)
    .get('/:token/pdf', publicController.handlePdf)
    .get('/:token/access-request', publicController.handleRequestForm)
    .post('/:token/access-request', form, publicController.handleRequest)

  return { shareRouter, publicShareRouter }
}
