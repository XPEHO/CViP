/** Business sector routes (`/sectors`): wires the service and the controller. */
import { createSectorController } from '../controllers/sector.controller.ts'
import type { Sector } from '../entities/Sector.ts'
import type { MergeableReferentialService } from '../services/referential.service.ts'
import { createReferentialRouter } from './referential.routes.ts'

/** Sector router. */
export const createSectorRouter = (service: MergeableReferentialService<Sector>) =>
  createReferentialRouter(createSectorController(service))
