import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'
import pino, { type Logger } from 'pino'
import type { AppConfig } from './config.js'

declare module 'express-serve-static-core' {
  interface Request {
    log?: Logger
  }
}

export function createLogger(config: AppConfig) {
  return pino({
    level: config.logLevel,
    redact: ['password', 'token', 'session', 'cookie', 'authorization', '*.password', '*.passwordHash'],
  })
}

export function logRequests(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const requestId = randomUUID()
    const start = performance.now()
    req.log = logger.child({ requestId })
    res.setHeader('X-Request-Id', requestId)
    res.on('finish', () => {
      const route: unknown = req.route?.path
      req.log?.info(
        {
          method: req.method,
          route: typeof route === 'string' ? route : undefined,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - start),
        },
        'Requisição HTTP',
      )
    })
    next()
  }
}
