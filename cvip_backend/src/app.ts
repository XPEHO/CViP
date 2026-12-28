/** Builds the Express application: security, public routes, session guard, protected routes and error handling. */
import express from 'express'
import type { Express } from 'express'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import type { AppServices } from './composition.ts'
import { buildOpenApiSpec } from './config/openapi.ts'
import { createRequireSession, requirePasswordChanged } from './middleware/auth.middleware.ts'
import { rejectCrossSiteWrites } from './middleware/cross-site.middleware.ts'
import { handleError, handleNotFound } from './middleware/error.middleware.ts'
import { createAuthRouters } from './routes/auth.routes.ts'
import { createClientRouter } from './routes/client.routes.ts'
import { createCvRouter } from './routes/cv.routes.ts'
import { createHealthRouter } from './routes/health.routes.ts'
import { createReferentialsRouter } from './routes/index.ts'
import { createMissionRouter, createProjectRouter } from './routes/project.routes.ts'
import { createSettingRouter } from './routes/setting.routes.ts'
import { createShareRouters } from './routes/share.routes.ts'

/** Largest JSON body accepted: a full master CV or version, far below the proxy limit. */
const JSON_LIMIT = '1mb'

/**
 * Creates the application on its services, without listening (no database is touched here); the frontend is
 * served from the same origin (proxy), so there is no CORS.
 */
export const createApp = (services: AppServices): Express => {
  const app = express()
  app.disable('x-powered-by')
  // One proxy (nginx, or Vite in dev) sits in front and appends the client's address to X-Forwarded-For:
  // `req.ip` is that address, which the rate limiters count by. Without it, every client would share the
  // proxy's address. The backend port must therefore stay reachable only through the proxy.
  app.set('trust proxy', 1)

  app.use(helmet())
  app.use(express.json({ limit: JSON_LIMIT }))
  // Before every route, public ones included: the login and the shared-link password form are writes too.
  app.use(rejectCrossSiteWrites)

  // The `/api` prefix belongs to the proxy (nginx in production, Vite in dev): it is stripped before
  // reaching this app, so the documentation is reachable at `/api/api-docs`.
  const spec = buildOpenApiSpec()
  app.get('/api-docs.json', (_req, res) => {
    res.json(spec)
  })
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec))

  // Public routes; everything mounted after the session guard needs a session, unknown routes included.
  const { loginRouter, sessionRouter, accountRouter } = createAuthRouters(services.auth)
  const { shareRouter, publicShareRouter } = createShareRouters(services.shares)
  app.use('/health', createHealthRouter(services.pingDatabase))
  app.use('/p', publicShareRouter)
  app.use(loginRouter)

  app.use(createRequireSession(services.auth))
  app.use(sessionRouter)
  app.use(requirePasswordChanged)
  app.use(accountRouter)
  app.use(createCvRouter(services.cv))
  app.use(shareRouter)
  app.use('/clients', createClientRouter(services.clients))
  app.use('/projects', createProjectRouter(services.projects, services.missions))
  app.use('/missions', createMissionRouter(services.missions, services.declaredMissions))
  app.use('/settings', createSettingRouter(services.settings))
  app.use(createReferentialsRouter(services))

  app.use(handleNotFound)
  app.use(handleError)
  return app
}
