import type { Prisma } from '@prisma/client'
import session, { type SessionData } from 'express-session'
import { prisma } from '../db.js'

declare module 'express-session' {
  interface SessionData {
    csrfToken?: string
    userId?: string
    authVersion?: number
  }
}

type GetCallback = (error: unknown, data?: SessionData | null) => void
type StoreCallback = (error?: unknown) => void

export class PrismaSessionStore extends session.Store {
  constructor(private readonly durationMs: number) {
    super()
  }

  get(id: string, callback: GetCallback) {
    void prisma.session
      .findUnique({
        where: { id },
        select: { data: true, expiresAt: true },
      })
      .then((entry) => {
        const live = entry && entry.expiresAt.getTime() > Date.now()
        callback(null, live ? (entry.data as unknown as SessionData) : null)
      }, callback)
  }

  set(id: string, data: SessionData, callback?: StoreCallback) {
    const expiresAt = data.cookie.expires ?? new Date(Date.now() + this.durationMs)
    const record = {
      expiresAt,
      data: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      userId: data.userId ?? null,
    }
    void prisma.session
      .upsert({
        where: { id },
        create: { id, ...record },
        update: record,
      })
      .then(
        () => callback?.(),
        (error: unknown) => callback?.(error),
      )
  }

  destroy(id: string, callback?: StoreCallback) {
    void prisma.session.deleteMany({ where: { id } }).then(
      () => callback?.(),
      (error: unknown) => callback?.(error),
    )
  }
}

export const cookieName = 'oficina.sid'

export function regenerateSession(req: Express.Request & { session: session.Session }) {
  return new Promise<void>((resolve, reject) => {
    req.session.regenerate((error: unknown) => (error ? reject(error) : resolve()))
  })
}

export function saveSession(req: Express.Request & { session: session.Session }) {
  return new Promise<void>((resolve, reject) => {
    req.session.save((error: unknown) => (error ? reject(error) : resolve()))
  })
}
