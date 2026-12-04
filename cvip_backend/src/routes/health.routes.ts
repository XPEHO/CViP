/** Health route (`/health`). */
import { Router } from 'express'
import { createHealthController } from '../controllers/health.controller.ts'

/** Health router: pings the database; the cause of a failure stays in the logs. */
export const createHealthRouter = (pingDatabase: () => Promise<unknown>): Router =>
  Router().get(
    '/',
    createHealthController(async () => {
      try {
        await pingDatabase()
      } catch (err) {
        console.error('Contrôle de santé : base injoignable', err)
        throw err
      }
    }),
  )
