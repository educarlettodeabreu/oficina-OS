import { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { dateBuckets, type Bucket, type DateRange } from './period.js'

const billedStatuses = ['COMPLETED', 'DELIVERED'] satisfies Prisma.EnumOrderStatusFilter['in']
const inactiveStatuses = [
  'COMPLETED',
  'DELIVERED',
  'CANCELED',
] satisfies Prisma.EnumOrderStatusFilter['notIn']

export const money = (value: Prisma.Decimal | null | undefined) => value?.toFixed(2) ?? '0.00'

export const orderRange = (range: DateRange, technicianId?: string): Prisma.OrderWhereInput => ({
  createdAt: { gte: range.from, lt: range.until },
  technicianId,
})

export const billingRange = (range: DateRange, technicianId?: string): Prisma.OrderWhereInput => ({
  completedAt: { gte: range.from, lt: range.until },
  status: { in: billedStatuses },
  technicianId,
})

export const paymentRange = (range: DateRange): Prisma.PaymentWhereInput => ({
  paidAt: { gte: range.from, lt: range.until },
})

const bucketCase = (buckets: Bucket[], field: Prisma.Sql) =>
  Prisma.sql`CASE ${Prisma.join(
    buckets.map(
      ({ key, start, end }) => Prisma.sql`WHEN ${field} >= ${start} AND ${field} < ${end} THEN ${key}`,
    ),
    ' ',
  )} END`

type CountBucket = { bucket: string; count: bigint }
type AmountBucket = { bucket: string; amount: Prisma.Decimal }

export async function orderSeries(range: DateRange, technicianId?: string) {
  const buckets = dateBuckets(range, 'adaptive')
  const scope = technicianId ? Prisma.sql`AND technicianId = ${technicianId}` : Prisma.empty
  const rows = await prisma.$queryRaw<CountBucket[]>`
    SELECT ${bucketCase(buckets, Prisma.sql`createdAt`)} AS bucket, COUNT(*) AS count
    FROM \`Order\`
    WHERE createdAt >= ${range.from} AND createdAt < ${range.until} ${scope}
    GROUP BY bucket
  `
  const counts = new Map(rows.map((row) => [row.bucket, Number(row.count)]))
  return buckets.map(({ key }) => ({ period: key, count: counts.get(key) ?? 0 }))
}

export async function financialSeries(range: DateRange) {
  const buckets = dateBuckets(range, 'month')
  const [billing, payments] = await Promise.all([
    prisma.$queryRaw<AmountBucket[]>`
      SELECT ${bucketCase(buckets, Prisma.sql`completedAt`)} AS bucket, SUM(total) AS amount
      FROM \`Order\`
      WHERE completedAt >= ${range.from} AND completedAt < ${range.until}
        AND status IN (${Prisma.join(billedStatuses)})
      GROUP BY bucket
    `,
    prisma.$queryRaw<AmountBucket[]>`
      SELECT ${bucketCase(buckets, Prisma.sql`paidAt`)} AS bucket, SUM(amount) AS amount
      FROM \`Payment\`
      WHERE paidAt >= ${range.from} AND paidAt < ${range.until}
      GROUP BY bucket
    `,
  ])
  const billed = new Map(billing.map((row) => [row.bucket, money(row.amount)]))
  const received = new Map(payments.map((row) => [row.bucket, money(row.amount)]))
  return buckets.map(({ key }) => ({
    period: key,
    billed: billed.get(key) ?? '0.00',
    received: received.get(key) ?? '0.00',
  }))
}

export async function financialSummary(range: DateRange) {
  const [billing, payments, outstanding] = await prisma.$transaction([
    prisma.order.aggregate({
      where: billingRange(range),
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: paymentRange(range),
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: {
        ...orderRange(range),
        status: { not: 'CANCELED' },
        financialStatus: { not: 'PAID' },
      },
      _sum: { total: true, paid: true },
    }),
  ])
  const accrued = billing._sum.total
  const netPending = outstanding._sum.total?.sub(outstanding._sum.paid ?? 0)
  return {
    billed: money(accrued),
    received: money(payments._sum.amount),
    pending: money(netPending),
    averageOrder: money(billing._count._all ? accrued?.div(billing._count._all) : null),
    payments: payments._count._all,
  }
}

export async function orderMetrics(range: DateRange, technicianId?: string) {
  const where = orderRange(range, technicianId)
  const [statuses, overdue] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], where, _count: { _all: true } }),
    prisma.order.count({
      where: { ...where, dueAt: { lt: new Date() }, status: { notIn: inactiveStatuses } },
    }),
  ])
  return {
    total: statuses.reduce((acc, row) => acc + row._count._all, 0),
    open: statuses.find((row) => row.status === 'OPEN')?._count._all ?? 0,
    inProgress: statuses.find((row) => row.status === 'IN_PROGRESS')?._count._all ?? 0,
    completed: statuses
      .filter((row) => billedStatuses.includes(row.status as (typeof billedStatuses)[number]))
      .reduce((acc, row) => acc + row._count._all, 0),
    overdue,
    statuses: statuses.map((row) => ({ status: row.status, count: row._count._all })),
  }
}

export async function topServices(range: DateRange, technicianId?: string) {
  const services = await prisma.orderItem.groupBy({
    by: ['serviceId'],
    where: { executed: true, order: billingRange(range, technicianId) },
    _sum: { quantity: true },
    orderBy: [{ _sum: { quantity: 'desc' } }, { serviceId: 'asc' }],
    take: 6,
  })
  const names = await prisma.service.findMany({
    where: { id: { in: services.map((row) => row.serviceId) } },
    select: { id: true, name: true },
  })
  const byId = new Map(names.map((service) => [service.id, service.name]))
  return services.map((row) => ({
    id: row.serviceId,
    name: byId.get(row.serviceId) ?? 'Serviço removido',
    count: row._sum.quantity ?? 0,
  }))
}

export async function productivity(range: DateRange, technicianId?: string) {
  const technicians = await prisma.order.groupBy({
    by: ['technicianId'],
    where: {
      ...billingRange(range, technicianId),
      technicianId: technicianId ?? { not: null },
    },
    _count: { id: true },
    orderBy: [{ _count: { id: 'desc' } }, { technicianId: 'asc' }],
    take: 6,
  })
  const ids = technicians.flatMap((row) => (row.technicianId ? [row.technicianId] : []))
  const names = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  })
  const byId = new Map(names.map((user) => [user.id, user.name]))
  return technicians.flatMap((row) =>
    row.technicianId
      ? [
          {
            id: row.technicianId,
            name: byId.get(row.technicianId) ?? 'Técnico',
            count: row._count.id,
          },
        ]
      : [],
  )
}
