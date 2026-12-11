import { Prisma } from '@prisma/client'
import type { Request } from 'express'
import type { z } from 'zod'
import { writeAudit } from '../audit.js'
import { hashPassword } from '../auth/service.js'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'
import { authUser, publicUserSelect, toAuthUser } from '../middleware/auth.js'
import type {
  auditQuery,
  createUserSchema,
  settingsSchema,
  updateUserSchema,
  usersQuery,
} from './schemas.js'

const companyId = 'company'
const companyDefaults = { id: companyId, name: 'Assistência Técnica', timezone: 'America/Sao_Paulo' }
const paginated = <T>(data: T[], page: number, pageSize: number, total: number) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
})

const userSelect = { ...publicUserSelect, createdAt: true, updatedAt: true } satisfies Prisma.UserSelect
type PublicUserRecord = Prisma.UserGetPayload<{ select: typeof userSelect }>

function serializeUser(user: PublicUserRecord) {
  const data = toAuthUser(user)
  if (!data) throw new HttpError(409, 'O perfil deste usuário não é suportado.', 'UNKNOWN_ROLE')
  return { ...data, createdAt: user.createdAt, updatedAt: user.updatedAt }
}

export async function listTechnicians() {
  return prisma.user.findMany({
    where: { active: true, role: { name: 'TECHNICIAN' } },
    select: { id: true, name: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })
}

export async function listUsers(query: z.infer<typeof usersQuery>) {
  const { page, pageSize, search, role, active, sortBy, sortDir } = query
  const where: Prisma.UserWhereInput = {
    active,
    role: role ? { name: role } : undefined,
    OR: search ? [{ name: { contains: search } }, { email: { contains: search } }] : undefined,
  }
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: userSelect,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: [{ [sortBy]: sortDir }, { id: 'asc' }],
    }),
    prisma.user.count({ where }),
  ])
  return paginated(rows.map(serializeUser), page, pageSize, total)
}

export async function getUser(id: string) {
  const record = await prisma.user.findUnique({ where: { id }, select: userSelect })
  if (!record) throw new HttpError(404, 'Usuário não encontrado.', 'NOT_FOUND')
  return serializeUser(record)
}

export async function createUser(req: Request, values: z.infer<typeof createUserSchema>) {
  const passwordHash = await hashPassword(values.password)
  return prisma.$transaction(async (db) => {
    const record = await db.user.create({
      data: {
        name: values.name,
        email: values.email,
        active: values.active,
        passwordHash,
        role: { connect: { name: values.role } },
      },
      select: userSelect,
    })
    await writeAudit(db, req, { action: 'USER_CREATED', entity: 'USER', entityId: record.id })
    return serializeUser(record)
  })
}

export async function updateUser(req: Request, id: string, values: z.infer<typeof updateUserSchema>) {
  const actor = authUser(req)
  if (actor.id === id && (values.active === false || (values.role && values.role !== 'ADMIN'))) {
    throw new HttpError(
      400,
      'Você precisa manter sua própria conta administrativa ativa.',
      'ADMIN_SELF_UPDATE',
    )
  }
  return prisma.$transaction(
    async (db) => {
      const stillAdmin = await db.user.findFirst({
        where: { id: actor.id, active: true, role: { name: 'ADMIN' } },
        select: { id: true },
      })
      if (!stillAdmin) throw new HttpError(403, 'Sua conta perdeu acesso administrativo.', 'FORBIDDEN')

      const current = await db.user.findUnique({ where: { id }, select: userSelect })
      if (!current) throw new HttpError(404, 'Usuário não encontrado.', 'NOT_FOUND')
      const invalidate =
        (values.active !== undefined && values.active !== current.active) ||
        (values.role !== undefined && values.role !== current.role.name) ||
        (values.email !== undefined && values.email !== current.email)
      const record = await db.user.update({
        where: { id },
        data: {
          name: values.name,
          email: values.email,
          active: values.active,
          role: values.role ? { connect: { name: values.role } } : undefined,
          authVersion: invalidate ? { increment: 1 } : undefined,
        },
        select: userSelect,
      })
      if (invalidate) await db.session.deleteMany({ where: { userId: id } })
      await writeAudit(db, req, {
        action: 'USER_UPDATED',
        entity: 'USER',
        entityId: id,
        details: { fields: Object.keys(values) },
      })
      return serializeUser(record)
    },
    { isolationLevel: 'Serializable' },
  )
}

export async function getSettings() {
  const record = await prisma.companySettings.findUnique({ where: { id: companyId } })
  return (
    record ?? {
      ...companyDefaults,
      document: null,
      phone: null,
      email: null,
      address: null,
      updatedAt: null,
    }
  )
}

export async function updateSettings(req: Request, values: z.infer<typeof settingsSchema>) {
  return prisma.$transaction(async (db) => {
    const record = await db.companySettings.upsert({
      where: { id: companyId },
      create: { ...companyDefaults, ...values },
      update: values,
    })
    await writeAudit(db, req, {
      action: 'SETTINGS_UPDATED',
      entity: 'COMPANY',
      entityId: companyId,
      details: { fields: Object.keys(values) },
    })
    return record
  })
}

export async function listAudit(query: z.infer<typeof auditQuery>) {
  const { page, pageSize, action, entity, actorId, search, sortDir } = query
  const where: Prisma.AuditLogWhereInput = {
    action,
    entity,
    actorId,
    OR: search ? [{ action: { contains: search } }, { entity: { contains: search } }] : undefined,
  }
  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { id: true, name: true } } },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: [{ createdAt: sortDir }, { id: 'desc' }],
    }),
    prisma.auditLog.count({ where }),
  ])
  return paginated(rows, page, pageSize, total)
}
