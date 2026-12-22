/** HTTP handlers of the projects. */
import type { RequestHandler } from 'express'
import { getId, toResponse } from '../mappers/http.mapper.ts'
import {
  getProjectChange,
  getProjectFilter,
  getProjectInput,
  toProjectResponse,
} from '../mappers/project.mapper.ts'
import { currentUser } from '../middleware/auth.middleware.ts'
import type { ProjectService } from '../services/project.service.ts'

/** HTTP handlers of the projects. */
export interface ProjectController {
  handleList: RequestHandler
  handleListSkills: RequestHandler
  handleGet: RequestHandler
  handleCreate: RequestHandler
  handleUpdate: RequestHandler
  handleRemove: RequestHandler
}

/** Creates the HTTP handlers of the projects. */
export const createProjectController = (service: ProjectService): ProjectController => ({
  handleList: async (req, res) => {
    const { items, total } = await service.list(currentUser(req), getProjectFilter(req))
    res.json({ items: items.map(toResponse), total })
  },

  handleListSkills: async (req, res) => {
    res.json(await service.listSkills(currentUser(req)))
  },

  handleGet: async (req, res) => {
    res.json(toProjectResponse(await service.get(currentUser(req), getId(req))))
  },

  handleCreate: async (req, res) => {
    const sheet = await service.create(currentUser(req), getProjectInput(req))
    res.status(201).json(toProjectResponse(sheet))
  },

  handleUpdate: async (req, res) => {
    const sheet = await service.update(currentUser(req), getId(req), getProjectChange(req))
    res.json(toProjectResponse(sheet))
  },

  handleRemove: async (req, res) => {
    await service.remove(currentUser(req), getId(req))
    res.status(204).end()
  },
})
