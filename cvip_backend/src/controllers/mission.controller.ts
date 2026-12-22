/** HTTP handlers of the missions, for the commercial team and for their consultant. */
import type { RequestHandler } from 'express'
import { getId } from '../mappers/http.mapper.ts'
import {
  getContribution,
  getMissionChange,
  getMissionInput,
  toMissionResponse,
  toProjectResponse,
} from '../mappers/project.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { MissionService } from '../services/mission.service.ts'

/** HTTP handlers of the missions. */
export interface MissionController {
  handleCreate: RequestHandler
  handleUpdate: RequestHandler
  handleRemove: RequestHandler
  handleListOwn: RequestHandler
  handleGetOwn: RequestHandler
  handleContribute: RequestHandler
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

  handleListOwn: async (req, res) => {
    res.json((await service.listOwn(currentUser(req))).map(toMissionResponse))
  },

  handleGetOwn: async (req, res) => {
    res.json(toMissionResponse(await service.getOwn(currentUser(req), getId(req))))
  },

  handleContribute: async (req, res) => {
    const mission = await service.contribute(currentUser(req), getId(req), getContribution(req))
    res.json(toMissionResponse(mission))
  },
})
