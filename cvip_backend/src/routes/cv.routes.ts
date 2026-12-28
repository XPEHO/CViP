/** Routes of the CVs and versions. */
import { Router } from 'express'
import { createCvController } from '../controllers/cv.controller.ts'
import type { CvService } from '../services/cv.service.ts'

/** Router of the CVs and versions; rights are checked per role and per consultant by the service. */
export const createCvRouter = (service: CvService): Router => {
  const controller = createCvController(service)

  return Router()
    .get('/consultants', controller.handleListConsultants)
    .get('/consultants/cities', controller.handleListCities)
    .put('/consultants/:id/city', controller.handleSetCity)
    .get('/consultants/:id/cv', controller.handleGetMasterCv)
    .put('/consultants/:id/cv', controller.handleSaveMasterCv)
    .get('/consultants/:id/cv/preview', controller.handlePreviewMasterCv)
    .get('/consultants/:id/cv/pdf', controller.handleMasterCvPdf)
    .post('/consultants/:id/cv/confirm', controller.handleConfirmMasterCv)
    .get('/consultants/:id/versions', controller.handleListVersions)
    .post('/consultants/:id/versions', controller.handleCreateVersion)
    .get('/versions', controller.handleListCurrentVersions)
    .get('/versions/:id', controller.handleGetVersion)
    .patch('/versions/:id', controller.handleUpdateVersion)
    .delete('/versions/:id', controller.handleDeleteVersion)
    .post('/versions/:id/duplicate', controller.handleDuplicateVersion)
    .get('/versions/:id/diff', controller.handleDiffVersion)
    .post('/versions/:id/resync', controller.handleResyncVersion)
    .get('/versions/:id/preview', controller.handlePreviewVersion)
    .post('/versions/:id/preview', controller.handlePreviewVersionDraft)
    .get('/versions/:id/pdf', controller.handleVersionPdf)
}
