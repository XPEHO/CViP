/** HTTP handlers of the master CVs and the commercial versions. */
import type { Request, RequestHandler } from 'express'
import type { CvVersion } from '../entities/CvVersion.ts'
import {
  getNewVersion,
  getCity,
  getReadCvDate,
  getResyncRequest,
  getVersionCopy,
  getVersionDraft,
  getVersionUpdate,
  parseMasterCv,
  toConsultantResponse,
  toMasterCvResponse,
  toOwnedVersionResponse,
  toResyncResponse,
  toVersionDiffResponse,
  toVersionResponse,
  toVersionSummaryResponse,
} from '../mappers/cv.mapper.ts'
import { getId } from '../mappers/http.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { CvService } from '../services/cv.service.ts'
import { sendCvHtml, sendCvPdf } from '../utils/cv-response.ts'
import { parseQueryBoolean, parseQueryString } from '../utils/validation.ts'

/** Master CV sent in the body of a request. */
const getMasterCvInput = (req: Request) =>
  parseMasterCv((req.body as { content?: unknown } | undefined)?.content)

/** HTTP handlers of the CVs and versions. */
export interface CvController {
  handleListConsultants: RequestHandler
  handleGetMasterCv: RequestHandler
  handleSaveMasterCv: RequestHandler
  handleListCities: RequestHandler
  handleSetCity: RequestHandler
  handleConfirmMasterCv: RequestHandler
  handlePreviewMasterCv: RequestHandler
  handleListCurrentVersions: RequestHandler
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
  handleMasterCvPdf: RequestHandler
}

/** Name written without the characters a file name cannot hold. */
const fileName = (name: string): string => name.replaceAll(/[^\p{L}\p{N}-]+/gu, '_')

/** File name of the PDF of a master CV. */
export const masterPdfName = (names: { lastName: string; firstName: string }): string =>
  `${fileName(names.lastName)}-${fileName(names.firstName)}-CV.pdf`

/** File name of the PDF of a version, without the characters a file name cannot hold. */
export const pdfName = (version: CvVersion): string => {
  const base = `${version.content.lastName}-${version.name}`
  return `${fileName(base)}.pdf`
}

/** Creates the HTTP handlers of the CVs and versions. */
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
    const saved = await service.saveMasterCv(
      currentUser(req),
      getId(req),
      getMasterCvInput(req),
      getReadCvDate(req),
    )
    res.json(toMasterCvResponse(saved))
  },

  handleListCities: async (_req, res) => {
    res.json(await service.listCities())
  },

  handleSetCity: async (req, res) => {
    const city = getCity(req)
    await service.setCity(currentUser(req), getId(req), city)
    res.json({ city })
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

  handleListCurrentVersions: async (req, res) => {
    const compare = parseQueryBoolean(req.query.gaps, 'gaps') !== false
    const versions = await service.listCurrentVersions(currentUser(req), compare)
    res.json(versions.map(toOwnedVersionResponse))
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

  handleMasterCvPdf: async (req, res) => {
    const { pdf, cv } = await service.masterCvPdf(currentUser(req), getId(req))
    sendCvPdf(res, pdf, masterPdfName(cv.content))
  },
})
