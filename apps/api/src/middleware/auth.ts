import type { Prisma } from '@prisma/client'
import type { Request, RequestHandler } from 'express'
import { roles, type RoleName, type SessionUser } from '@ordem/shared'
import { regenerateSession } from '../auth/session-store.js'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'

export { roles }
export type Role = RoleName
export type AuthUser = SessionUser

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser
  }
}

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  active: true,
  authVersion: true,
  role: { select: { name: true, permissions: { select: { key: true } } } },
} satisfies Prisma.UserSelect

type UserRecord = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>

export function toAuthUser(user: UserRecord): AuthUser | null {
  const role = roles.find((known) => known === user.role.name)
  if (!role) return null
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role,
    permissions: user.role.permissions.map(({ key }) => key).sort(),
    active: user.active,
  }
}

export const attachUser: RequestHandler = async (req, _res, next) => {
  if (req.session.userId) {
    const record = await prisma.user.findUnique({
      where: { id: req.session.userId },
      select: publicUserSelect,
    })
    if (record?.active && record.authVersion === req.session.authVersion) {
      req.user = toAuthUser(record) ?? undefined
    }
    if (!req.user) await regenerateSession(req)
  }
  next()
}

export function authUser(req: Request): AuthUser {
  if (!req.user) throw new HttpError(401, 'Entre para acessar este recurso.', 'UNAUTHENTICATED')
  return req.user
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  authUser(req)
  next()
}

export function hasPermission(user: AuthUser, ...keys: string[]) {
  return user.role === 'ADMIN' || keys.some((key) => user.permissions.includes(key))
}

export function requireRole(...allowed: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!allowed.includes(authUser(req).role)) {
      throw new HttpError(403, 'Você não tem acesso a este recurso.', 'FORBIDDEN')
    }
    next()
  }
}

export function requirePermission(...keys: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!hasPermission(authUser(req), ...keys)) {
      throw new HttpError(403, 'Você não tem permissão para esta ação.', 'FORBIDDEN')
    }
    next()
  }
}
