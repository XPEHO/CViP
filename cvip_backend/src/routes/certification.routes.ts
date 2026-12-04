/** Certification routes (`/certifications`): wires the service and the controller. */
import { createCertificationController } from '../controllers/certification.controller.ts'
import type { Certification } from '../entities/Certification.ts'
import type { MergeableReferentialService } from '../services/referential.service.ts'
import { createReferentialRouter } from './referential.routes.ts'

/** Certification router. */
export const createCertificationRouter = (service: MergeableReferentialService<Certification>) =>
  createReferentialRouter(createCertificationController(service))
