import type { Prisma } from '@prisma/client'
import type { Request } from 'express'

interface AuditEvent {
  action: string
  entity: string
  entityId?: string
  metadata?: Prisma.InputJsonValue
  details?: Prisma.InputJsonValue
  actorId?: string
}

export async function writeAudit(db: Prisma.TransactionClient, req: Request, event: AuditEvent) {
  await db.auditLog.create({
    data: {
      action: event.action,
      entity: event.entity,
      entityId: event.entityId,
      actorId: event.actorId ?? req.user?.id,
      details: event.details ?? event.metadata,
    },
  })
}
