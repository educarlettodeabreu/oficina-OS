import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { Request } from 'express'
import type { z } from 'zod'
import type { loginSchema } from './schemas.js'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'
import { publicUserSelect, toAuthUser } from '../middleware/auth.js'
import { writeAudit } from '../audit.js'

const bcryptCost = 12
const dummyHash = bcrypt.hash(randomBytes(24).toString('hex'), bcryptCost)

export function hashPassword(password: string) {
  return bcrypt.hash(password, bcryptCost)
}

export async function verifyLogin(req: Request, input: z.infer<typeof loginSchema>) {
  const fallbackHash = await dummyHash
  const record = await prisma.user.findUnique({
    where: { email: input.email },
    select: { ...publicUserSelect, passwordHash: true },
  })
  const match = await bcrypt.compare(input.password, record?.passwordHash ?? fallbackHash)
  const user = record?.active && match ? toAuthUser(record) : null
  if (!record || !user) {
    await writeAudit(prisma, req, { action: 'LOGIN_FAILED', entity: 'AUTH' })
    req.log?.warn('Tentativa de autenticação recusada')
    throw new HttpError(401, 'E-mail ou senha inválidos.', 'INVALID_CREDENTIALS')
  }
  await writeAudit(prisma, req, { action: 'LOGIN', entity: 'AUTH', actorId: user.id })
  req.log?.info({ userId: user.id }, 'Autenticação aceita')
  return { user, authVersion: record.authVersion }
}

export async function changePassword(
  req: Request,
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  const record = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, authVersion: true },
  })
  if (!record || !(await bcrypt.compare(currentPassword, record.passwordHash))) {
    throw new HttpError(400, 'A senha atual está incorreta.', 'INVALID_PASSWORD')
  }
  const passwordHash = await hashPassword(newPassword)
  return prisma.$transaction(async (db) => {
    const updated = await db.user.updateMany({
      where: { id: userId, authVersion: record.authVersion, active: true },
      data: { passwordHash, authVersion: { increment: 1 } },
    })
    if (!updated.count) {
      throw new HttpError(409, 'A conta foi alterada. Entre novamente.', 'ACCOUNT_UPDATED')
    }
    await db.session.deleteMany({ where: { userId } })
    await writeAudit(db, req, { action: 'PASSWORD_CHANGED', entity: 'USER', entityId: userId })
    return record.authVersion + 1
  })
}
