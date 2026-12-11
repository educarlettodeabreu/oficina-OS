import { FinancialStatus, OrderStatus, PaymentMethod, Priority } from '@prisma/client'
import { z } from 'zod'
import {
  idSchema,
  isoDate,
  moneySchema,
  optionalText,
  pageQuery,
  queryDate,
  queryFlag,
} from './validation.js'

const line = z.strictObject({
  id: idSchema.optional(),
  serviceId: idSchema,
  quantity: z.number().int().min(1).max(9999),
  unitPrice: moneySchema.optional(),
  discount: moneySchema.optional(),
  executed: z.boolean().optional(),
})
const lines = z
  .array(line)
  .max(100)
  .refine((items) => new Set(items.map((item) => item.serviceId)).size === items.length, {
    message: 'Use um único item por serviço e indique a quantidade.',
  })

export const orderBody = z.strictObject({
  customerId: idSchema,
  equipmentId: idSchema.nullish(),
  technicianId: idSchema.nullish(),
  problem: z.string().trim().min(3).max(8000),
  diagnosis: optionalText(8000),
  technicalNotes: optionalText(8000),
  internalNotes: optionalText(8000),
  priority: z.enum(Priority).optional(),
  dueAt: isoDate.nullish().transform((date) => (date ? new Date(date) : date)),
  discount: moneySchema.optional(),
  items: lines.optional(),
})

const executedItemIds = z
  .array(idSchema)
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, 'Não repita os identificadores dos itens.')

export const orderPatch = orderBody
  .partial()
  .extend({ executedItemIds: executedItemIds.optional() })
  .refine((payload) => payload.executedItemIds === undefined || payload.items === undefined, {
    message: 'Atualize os itens e marque a execução em operações separadas.',
  })

export const orderQuery = pageQuery
  .extend({
    customerId: idSchema.optional(),
    equipmentId: idSchema.optional(),
    technicianId: idSchema.optional(),
    status: z.enum(OrderStatus).optional(),
    priority: z.enum(Priority).optional(),
    financialStatus: z.enum(FinancialStatus).optional(),
    start: queryDate.optional(),
    end: queryDate.optional(),
    overdue: queryFlag.optional(),
    sortBy: z.enum(['number', 'createdAt', 'updatedAt', 'dueAt', 'priority', 'total']).optional(),
  })
  .refine(({ start, end }) => !start || !end || start <= end, {
    path: ['end'],
    message: 'O término do período deve ser posterior ou igual ao início.',
  })

export const orderStatusBody = z
  .strictObject({ status: z.enum(OrderStatus), reason: optionalText(2000) })
  .refine(({ status, reason }) => status !== 'CANCELED' || Boolean(reason && reason.length >= 3), {
    path: ['reason'],
    message: 'Informe a justificativa do cancelamento.',
  })

export const paymentBody = z.strictObject({
  amount: moneySchema.refine((amount) => /[1-9]/.test(amount), 'O pagamento deve ser maior que zero.'),
  method: z.enum(PaymentMethod),
  paidAt: isoDate.optional().transform((date) => (date ? new Date(date) : undefined)),
  notes: optionalText(2000),
  idempotencyKey: z
    .string()
    .trim()
    .min(8)
    .max(191)
    .regex(/^[A-Za-z0-9_.:-]+$/),
})
