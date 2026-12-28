/** Project and mission routes: the services check the rights. */
import { Router } from 'express'
import {
  createDeclaredMissionController,
  createMissionController,
} from '../controllers/mission.controller.ts'
import { createProjectController } from '../controllers/project.controller.ts'
import type { DeclaredMissionService } from '../services/declared-mission.service.ts'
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

/** Mission router: the view of the missions, their changes, and the missions the consultants added. */
export const createMissionRouter = (
  service: MissionService,
  declaredMissions: DeclaredMissionService,
): Router => {
  const controller = createMissionController(service)
  const declared = createDeclaredMissionController(declaredMissions)
  return Router()
    .get('/', controller.handleOverview)
    .get('/declared', declared.handleList)
    .patch('/declared/:id', declared.handleDismiss)
    .post('/declared/:id/mission', declared.handleCreateMission)
    .patch('/:id', controller.handleUpdate)
    .delete('/:id', controller.handleRemove)
}
