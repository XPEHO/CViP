/** HTTP handlers of the master CVs, the commercial versions and their shares (internal interface). */
import type { Request, RequestHandler } from 'express'
import type { CvVersion } from '../entities/CvVersion.ts'
import {
  getNewVersion,
  getReadCvDate,
  getResyncRequest,
  getShareRequest,
  getVersionCopy,
  getVersionDraft,
  getVersionUpdate,
  parseCvContent,
  toConsultantResponse,
  toIssuedShareResponse,
  toMasterCvResponse,
  toResyncResponse,
  toShareResponse,
  toVersionDiffResponse,
  toVersionResponse,
  toVersionSummaryResponse,
} from '../mappers/cv.mapper.ts'
import { getId } from '../mappers/http.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { CvService } from '../services/cv.service.ts'
import { sendCvHtml, sendCvPdf } from '../utils/cv-response.ts'
import { parseQueryBoolean, parseQueryString } from '../utils/validation.ts'

/** Master CV content sent in the body of a request. */
const getMasterCvContent = (req: Request) =>
  parseCvContent((req.body as { content?: unknown } | undefined)?.content)

/** HTTP handlers of the CVs, versions and shares. */
export interface CvController {
  handleListConsultants: RequestHandler
  handleGetMasterCv: RequestHandler
  handleSaveMasterCv: RequestHandler
  handleConfirmMasterCv: RequestHandler
  handlePreviewMasterCv: RequestHandler
  handlePreviewMasterCvDraft: RequestHandler
  handleListVersions: RequestHandler
  handleCreateVersion: RequestHandler
  handleGetVersion: RequestHandler
  handleUpdateVersion: RequestHandler
  handleDeleteVersion: RequestHandler
  handleDuplicateVersion: RequestHandler
  handleResyncVersion: RequestHandler
  handleDiffVersion: RequestHandler
  handlePreviewVersion: RequestHandler
  handlePreviewVersionDraft: RequestHandler
  handleVersionPdf: RequestHandler
  handleCreateShare: RequestHandler
  handleListShares: RequestHandler
  handleRevokeShare: RequestHandler
  handleRevokeRecipient: RequestHandler
}

/** File name of the PDF of a version, without the characters a file name cannot hold. */
export const pdfName = (version: CvVersion): string =>
  `${version.content.lastName}-${version.name}`.replaceAll(/[^\p{L}\p{N}-]+/gu, '_') + '.pdf'

/** Creates the HTTP handlers of the CVs, versions and shares. */
export const createCvController = (service: CvService): CvController => ({
  handleListConsultants: async (req, res) => {
    const q = parseQueryString(req.query.q, 'q')?.trim() || undefined
    const includeInactive = parseQueryBoolean(req.query.include_inactive, 'include_inactive')
    res.json(
      (await service.listConsultants(currentUser(req), { q, includeInactive })).map(
        toConsultantResponse,
      ),
    )
  },

  handleGetMasterCv: async (req, res) => {
    res.json(toMasterCvResponse(await service.getMasterCv(currentUser(req), getId(req))))
  },

  handleSaveMasterCv: async (req, res) => {
    const saved = await service.saveMasterCv(currentUser(req), getId(req), getMasterCvContent(req))
    res.json(toMasterCvResponse(saved))
  },

  handleConfirmMasterCv: async (req, res) => {
    const confirmedAt = await service.confirmMasterCv(
      currentUser(req),
      getId(req),
      getReadCvDate(req),
    )
    res.json({ confirmed_at: confirmedAt })
  },

  handlePreviewMasterCv: async (req, res) => {
    sendCvHtml(res, await service.renderMasterCv(currentUser(req), getId(req)))
  },

  handlePreviewMasterCvDraft: async (req, res) => {
    const content = getMasterCvContent(req)
    sendCvHtml(res, await service.renderMasterCvDraft(currentUser(req), getId(req), content))
  },

  handleListVersions: async (req, res) => {
    const versions = await service.listVersions(currentUser(req), getId(req))
    res.json(versions.map((v) => toVersionSummaryResponse(v, v.outdated)))
  },

  handleCreateVersion: async (req, res) => {
    const version = await service.createVersion(currentUser(req), getId(req), getNewVersion(req))
    res.status(201).json(toVersionResponse(version))
  },

  handleGetVersion: async (req, res) => {
    const { version, outdated, consultantActive } = await service.getVersion(
      currentUser(req),
      getId(req),
    )
    res.json(toVersionResponse(version, outdated, consultantActive))
  },

  handleUpdateVersion: async (req, res) => {
    const { version, outdated, consultantActive } = await service.updateVersion(
      currentUser(req),
      getId(req),
      getVersionUpdate(req),
    )
    res.json(toVersionResponse(version, outdated, consultantActive))
  },

  handleDeleteVersion: async (req, res) => {
    await service.deleteVersion(currentUser(req), getId(req))
    res.status(204).end()
  },

  handleDuplicateVersion: async (req, res) => {
    const copy = getVersionCopy(req)
    const version = await service.duplicateVersion(currentUser(req), getId(req), copy)
    res.status(201).json(toVersionResponse(version))
  },

  handleDiffVersion: async (req, res) => {
    res.json(toVersionDiffResponse(await service.diffVersion(currentUser(req), getId(req))))
  },

  handleResyncVersion: async (req, res) => {
    const request = getResyncRequest(req)
    res.json(toResyncResponse(await service.resyncVersion(currentUser(req), getId(req), request)))
  },

  handlePreviewVersion: async (req, res) => {
    sendCvHtml(res, await service.renderVersion(currentUser(req), getId(req)))
  },

  handlePreviewVersionDraft: async (req, res) => {
    const draft = getVersionDraft(req)
    sendCvHtml(res, await service.renderVersionDraft(currentUser(req), getId(req), draft))
  },

  handleVersionPdf: async (req, res) => {
    const { pdf, version } = await service.versionPdf(currentUser(req), getId(req))
    sendCvPdf(res, pdf, pdfName(version))
  },

  // Tokens and passwords are returned once; the commercial passes them on, no e-mail is sent.
  handleCreateShare: async (req, res) => {
    const share = await service.createShare(currentUser(req), getId(req), getShareRequest(req))
    res.status(201).json(toIssuedShareResponse(share))
  },

  handleListShares: async (req, res) => {
    res.json((await service.listShares(currentUser(req), getId(req))).map(toShareResponse))
  },

  handleRevokeShare: async (req, res) => {
    await service.revokeShare(currentUser(req), getId(req))
    res.status(204).end()
  },

  handleRevokeRecipient: async (req, res) => {
    await service.revokeRecipient(currentUser(req), getId(req))
    res.status(204).end()
  },
})
