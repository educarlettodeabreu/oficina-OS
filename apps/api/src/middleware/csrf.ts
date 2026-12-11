import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { Request, RequestHandler } from 'express'
import type { AppConfig } from '../config.js'
import { HttpError } from '../errors.js'

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export function csrfToken(req: Request) {
  req.session.csrfToken ??= randomBytes(32).toString('base64url')
  return req.session.csrfToken
}

export function protectCsrf(config: AppConfig): RequestHandler {
  return (req, _res, next) => {
    if (safeMethods.has(req.method)) {
      next()
      return
    }

    const origin = req.get('origin')
    const host = req.get('host')
    const allowedOrigin = config.origin ?? `${req.protocol}://${host}`
    if ((origin && origin !== allowedOrigin) || req.get('sec-fetch-site') === 'cross-site') {
      next(new HttpError(403, 'A origem da requisição não é autorizada.', 'INVALID_ORIGIN'))
      return
    }

    const supplied = req.get('x-csrf-token')
    const stored = req.session.csrfToken
    if (!supplied || !stored || supplied.length !== stored.length) {
      next(
        new HttpError(403, 'Sua sessão expirou. Atualize a página e tente novamente.', 'INVALID_CSRF'),
      )
      return
    }

    const suppliedBytes = Buffer.from(supplied)
    const storedBytes = Buffer.from(stored)
    if (suppliedBytes.length !== storedBytes.length || !timingSafeEqual(suppliedBytes, storedBytes)) {
      next(
        new HttpError(403, 'Sua sessão expirou. Atualize a página e tente novamente.', 'INVALID_CSRF'),
      )
      return
    }
    next()
  }
}
