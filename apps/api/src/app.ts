import { existsSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express, { Router, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import session from 'express-session'
import helmet from 'helmet'
import { z } from 'zod'
import { adminRouter } from './admin/router.js'
import { authRouter } from './auth/router.js'
import { cookieName, PrismaSessionStore } from './auth/session-store.js'
import { readConfig, type AppConfig } from './config.js'
import { prisma } from './db.js'
import { apiNotFound, handleError } from './errors.js'
import { insightsRouter } from './insights/index.js'
import { createLogger, logRequests } from './logging.js'
import { attachUser, requireAuth } from './middleware/auth.js'
import { protectCsrf } from './middleware/csrf.js'
import { docsRouter, openApi } from './openapi.js'
import { operationsRouter } from './operations/router.js'

const defaultStaticDir = fileURLToPath(new URL('../../web/dist', import.meta.url))

const health: RequestHandler = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ data: { status: 'ok', database: 'ok' } })
  } catch (error) {
    req.log?.warn({ errorType: error instanceof Error ? error.name : 'Unknown' }, 'Banco indisponível')
    res
      .status(503)
      .json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Banco de dados indisponível.' } })
  }
}

export function createApp(config: AppConfig = readConfig()) {
  z.config(z.locales.pt())
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.trustProxy)
  app.set('query parser', 'simple')

  app.use(logRequests(createLogger(config)))
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'connect-src': ["'self'"],
          'img-src': ["'self'", 'data:', 'blob:'],
          'object-src': ["'none'"],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': config.production ? [] : null,
        },
      },
      strictTransportSecurity: config.production ? undefined : false,
    }),
  )
  app.get('/health', health)
  app.use('/api/docs', docsRouter)

  const api = Router()
  api.get('/health', health)
  api.get('/docs', (_req, res) => res.redirect('/api/docs'))
  api.get('/openapi.json', (_req, res) => res.json(openApi))
  api.use((_, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  api.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: config.mode === 'test' ? 1000 : 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        error: { code: 'RATE_LIMITED', message: 'Muitas requisições. Aguarde e tente novamente.' },
      },
    }),
  )
  api.use(express.json({ limit: '128kb' }))
  api.use(
    session({
      name: cookieName,
      secret: config.sessionSecret,
      store: new PrismaSessionStore(config.sessionDurationMs),
      resave: false,
      saveUninitialized: false,
      rolling: false,
      cookie: {
        maxAge: config.sessionDurationMs,
        sameSite: 'lax',
        secure: config.cookieSecure,
        httpOnly: true,
      },
    }),
  )
  api.use(attachUser)
  api.use(protectCsrf(config))
  api.use('/auth', authRouter(config))
  api.use(requireAuth, adminRouter, operationsRouter, insightsRouter)
  api.use(apiNotFound)
  app.use('/api/v1', api)
  app.use('/api', apiNotFound)

  const staticDir = config.staticDir || defaultStaticDir
  if (existsSync(join(staticDir, 'index.html'))) {
    const root = resolve(staticDir)
    const index = join(root, 'index.html')
    app.use(
      '/assets',
      express.static(join(root, 'assets'), { immutable: true, maxAge: '1y', fallthrough: true }),
    )
    app.use(express.static(root, { index: false }))
    app.get('/{*path}', (req, res, next) => {
      if (extname(req.path) || !req.accepts('html')) {
        next()
        return
      }
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(index)
    })
  }

  app.use(apiNotFound)
  app.use(handleError)
  return app
}
