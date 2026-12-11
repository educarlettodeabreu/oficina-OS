import { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import type { DateRange } from './period.js'
import {
  financialSeries,
  financialSummary,
  money,
  orderMetrics,
  orderRange,
  orderSeries,
  productivity,
  topServices,
} from './repository.js'

export const orderColumns = {
  id: true,
  number: true,
  problem: true,
  status: true,
  priority: true,
  createdAt: true,
  dueAt: true,
  completedAt: true,
  customer: { select: { name: true } },
  equipment: { select: { type: true, brand: true, model: true } },
  technician: { select: { name: true } },
} satisfies Prisma.OrderSelect

export async function operationalReport(range: DateRange, technicianId?: string) {
  const [metrics, orders, services, technicians] = await Promise.all([
    orderMetrics(range, technicianId),
    orderSeries(range, technicianId),
    topServices(range, technicianId),
    productivity(range, technicianId),
  ])
  return { ...metrics, orders, services, technicians }
}

export async function dashboard(range: DateRange, scope: { technicianId?: string; finance: boolean }) {
  const { technicianId, finance } = scope
  const where = orderRange(range, technicianId)
  const [operations, registeredCustomers, financial, financialChart, recent, activity] =
    await Promise.all([
      operationalReport(range, technicianId),
      technicianId
        ? prisma.customer.count({ where: { orders: { some: where } } })
        : prisma.customer.count({ where: { createdAt: { lt: range.until } } }),
      finance ? financialSummary(range) : null,
      finance ? financialSeries(range) : null,
      prisma.order.findMany({
        where,
        select: { ...orderColumns, total: finance },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 6,
      }),
      prisma.orderHistory.findMany({
        where: {
          createdAt: { gte: range.from, lt: range.until },
          order: technicianId ? { technicianId } : undefined,
          OR: [{ toStatus: { not: null } }, { action: { in: ['CREATED', 'STATUS_CHANGED'] } }],
        },
        select: {
          id: true,
          action: true,
          toStatus: true,
          actor: { select: { name: true } },
          order: { select: { id: true, number: true } },
          createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
      }),
    ])

  return {
    period: { start: range.start, end: range.end },
    operations,
    registeredCustomers,
    financial,
    financialChart,
    recent: recent.map(({ total, ...order }) => ({
      ...order,
      ...(finance ? { total: money(total) } : {}),
    })),
    activity,
  }
}

export const paymentColumns = {
  id: true,
  amount: true,
  method: true,
  paidAt: true,
  notes: true,
  order: { select: { id: true, number: true, customer: { select: { name: true } } } },
  createdBy: { select: { name: true } },
} satisfies Prisma.PaymentSelect
