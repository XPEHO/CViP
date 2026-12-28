/** HTTP handlers of the missions, and of those the consultants added to their CV. */
import type { RequestHandler } from 'express'
import { getId, toResponse } from '../mappers/http.mapper.ts'
import {
  getDeclaredMissionInput,
  getDismissed,
  getMissionChange,
  getMissionInput,
  toMissionOverviewResponse,
  toProjectResponse,
} from '../mappers/project.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { DeclaredMissionService } from '../services/declared-mission.service.ts'
import type { MissionService } from '../services/mission.service.ts'

/** HTTP handlers of the missions. */
export interface MissionController {
  handleCreate: RequestHandler
  handleUpdate: RequestHandler
  handleRemove: RequestHandler
  handleOverview: RequestHandler
}

/** Creates the HTTP handlers of the missions. */
export const createMissionController = (service: MissionService): MissionController => ({
  handleCreate: async (req, res) => {
    const sheet = await service.create(currentUser(req), getId(req), getMissionInput(req))
    res.status(201).json(toProjectResponse(sheet))
  },

  handleUpdate: async (req, res) => {
    const sheet = await service.update(currentUser(req), getId(req), getMissionChange(req))
    res.json(toProjectResponse(sheet))
  },

  handleRemove: async (req, res) => {
    res.json(toProjectResponse(await service.remove(currentUser(req), getId(req))))
  },

  handleOverview: async (req, res) => {
    res.json(toMissionOverviewResponse(await service.overview(currentUser(req))))
  },
})

/** HTTP handlers of the missions added by the consultants. */
export interface DeclaredMissionController {
  handleList: RequestHandler
  handleDismiss: RequestHandler
  handleCreateMission: RequestHandler
}

/** Creates the HTTP handlers of the missions added by the consultants. */
export const createDeclaredMissionController = (
  service: DeclaredMissionService,
): DeclaredMissionController => ({
  handleList: async (req, res) => {
    res.json((await service.list(currentUser(req))).map(toResponse))
  },

  handleDismiss: async (req, res) => {
    await service.setDismissed(currentUser(req), getId(req), getDismissed(req))
    res.status(204).end()
  },

  handleCreateMission: async (req, res) => {
    const values = getDeclaredMissionInput(req)
    const sheet = await service.createMission(currentUser(req), getId(req), values)
    res.status(201).json(toProjectResponse(sheet))
  },
})
