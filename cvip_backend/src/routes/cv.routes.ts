/** CV, version and share routes, and the public page of the personal links. */
import express, { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCvController } from '../controllers/cv.controller.ts'
import {
  createPublicShareController,
  sendTooManyRequestsPage,
} from '../controllers/public-share.controller.ts'
import type { CvService } from '../services/cv.service.ts'

/** Routers of the CVs: internal (rights checked per role and per consultant by the service) and public pages. */
export const createCvRouters = (service: CvService) => {
  const controller = createCvController(service)
  const publicController = createPublicShareController(service)

  /** Internal CV router. */
  const cvRouter = Router()
    .get('/consultants', controller.handleListConsultants)
    .get('/consultants/:id/cv', controller.handleGetMasterCv)
    .put('/consultants/:id/cv', controller.handleSaveMasterCv)
    .get('/consultants/:id/cv/preview', controller.handlePreviewMasterCv)
    .post('/consultants/:id/cv/preview', controller.handlePreviewMasterCvDraft)
    .post('/consultants/:id/cv/confirm', controller.handleConfirmMasterCv)
    .get('/consultants/:id/versions', controller.handleListVersions)
    .post('/consultants/:id/versions', controller.handleCreateVersion)
    .get('/versions/:id', controller.handleGetVersion)
    .patch('/versions/:id', controller.handleUpdateVersion)
    .delete('/versions/:id', controller.handleDeleteVersion)
    .post('/versions/:id/duplicate', controller.handleDuplicateVersion)
    .get('/versions/:id/diff', controller.handleDiffVersion)
    .post('/versions/:id/resync', controller.handleResyncVersion)
    .get('/versions/:id/preview', controller.handlePreviewVersion)
    .post('/versions/:id/preview', controller.handlePreviewVersionDraft)
    .get('/versions/:id/pdf', controller.handleVersionPdf)
    .get('/versions/:id/shares', controller.handleListShares)
    .post('/versions/:id/shares', controller.handleCreateShare)
    .post('/shares/:id/revoke', controller.handleRevokeShare)
    .post('/share-recipients/:id/revoke', controller.handleRevokeRecipient)

  /** Limits the requests on the shared pages per client address (password guessing, scraping). */
  const publicRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: sendTooManyRequestsPage,
  })

  /** Public router of the personal links (`/p/:token`), isolated from the internal interface. */
  const publicShareRouter = Router()
    .use(publicRateLimiter)
    .get('/:token', publicController.handleShow)
    .post(
      '/:token',
      express.urlencoded({ extended: false, limit: '2kb' }),
      publicController.handleUnlock,
    )
    .get('/:token/pdf', publicController.handlePdf)

  return { cvRouter, publicShareRouter }
}
