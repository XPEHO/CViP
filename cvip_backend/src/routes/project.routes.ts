/** Project and mission routes: the services check the rights. */
import { Router } from 'express'
import { createMissionController } from '../controllers/mission.controller.ts'
import { createProjectController } from '../controllers/project.controller.ts'
import type { MissionService } from '../services/mission.service.ts'
import type { ProjectService } from '../services/project.service.ts'

/** Project router, with the creation of the missions of a project. */
export const createProjectRouter = (projects: ProjectService, missions: MissionService): Router => {
  const controller = createProjectController(projects)
  return Router()
    .get('/', controller.handleList)
    .post('/', controller.handleCreate)
    .get('/skills', controller.handleListSkills)
    .get('/:id', controller.handleGet)
    .patch('/:id', controller.handleUpdate)
    .delete('/:id', controller.handleRemove)
    .post('/:id/missions', createMissionController(missions).handleCreate)
}

/** Mission router: the commercial changes and deletes a mission, its consultant reads it and fills it in. */
export const createMissionRouter = (service: MissionService): Router => {
  const controller = createMissionController(service)
  return Router()
    .get('/mine', controller.handleListOwn)
    .get('/:id', controller.handleGetOwn)
    .patch('/:id', controller.handleUpdate)
    .delete('/:id', controller.handleRemove)
    .patch('/:id/contribution', controller.handleContribute)
}
