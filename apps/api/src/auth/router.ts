import type { Request } from 'express'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { ApiResponse, SessionPayload } from '@ordem/shared'
import type { AppConfig } from '../config.js'
import { prisma } from '../db.js'
import { writeAudit } from '../audit.js'
import { authUser, requireAuth } from '../middleware/auth.js'
import { csrfToken } from '../middleware/csrf.js'
import { changePasswordSchema, loginSchema } from './schemas.js'
import { changePassword, verifyLogin } from './service.js'
import { cookieName, regenerateSession, saveSession } from './session-store.js'

function sessionResponse(req: Request): ApiResponse<SessionPayload> {
  return { data: { user: req.user ?? null, csrfToken: csrfToken(req) } }
}

export function authRouter(config: AppConfig) {
  const router = Router()
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.mode === 'test' ? 100 : 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
      error: {
        code: 'TOO_MANY_ATTEMPTS',
        message: 'Muitas tentativas. Tente novamente em alguns minutos.',
      },
    },
  })

  router.get('/session', (req, res) => {
    res.json(sessionResponse(req))
  })

  router.get('/csrf', (req, res) => {
    res.json({ data: { csrfToken: csrfToken(req) } })
  })

  router.post('/login', authLimit, async (req, res) => {
    const { user, authVersion } = await verifyLogin(req, loginSchema.parse(req.body))
    await regenerateSession(req)
    req.session.userId = user.id
    req.session.authVersion = authVersion
    req.user = user
    const payload = sessionResponse(req)
    await saveSession(req)
    res.json(payload)
  })

  router.post('/logout', async (req, res) => {
    const identity = req.user?.id
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((error: unknown) => (error ? reject(error) : resolve()))
    })
    if (identity) {
      await writeAudit(prisma, req, { action: 'LOGOUT', entity: 'AUTH', actorId: identity })
    }
    res.clearCookie(cookieName, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
    })
    res.status(204).end()
  })

  router.patch('/password', requireAuth, authLimit, async (req, res) => {
    const user = authUser(req)
    const values = changePasswordSchema.parse(req.body)
    const authVersion = await changePassword(req, user.id, values.currentPassword, values.newPassword)
    await regenerateSession(req)
    req.session.userId = user.id
    req.session.authVersion = authVersion
    const payload = sessionResponse(req)
    await saveSession(req)
    res.json(payload)
  })

  return router
}
