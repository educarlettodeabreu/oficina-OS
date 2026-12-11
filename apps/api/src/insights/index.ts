import { Router, type Response } from 'express'
import { OrderStatus, PaymentMethod, type Prisma } from '@prisma/client'
import { paymentLabels, statusLabels } from '@ordem/shared'
import { z } from 'zod'
import { pipeline } from 'node:stream/promises'
import { prisma } from '../db.js'
import { authUser, requirePermission, requireRole } from '../middleware/auth.js'
import { getDateRange, periodQuery } from './period.js'
import { financialSeries, financialSummary, money, orderRange, paymentRange } from './repository.js'
import { dashboard, operationalReport, orderColumns, paymentColumns } from './service.js'

export const insightsRouter = Router()

const pageQuery = periodQuery.extend({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  search: z.string().trim().max(120).optional(),
})

const paymentQuery = pageQuery.extend({
  method: z.enum(PaymentMethod).optional(),
  sortBy: z.enum(['paidAt', 'amount']).default('paidAt'),
})
const reportQuery = pageQuery.extend({
  status: z.enum(OrderStatus).optional(),
  sortBy: z.enum(['createdAt', 'number']).default('createdAt'),
})

function paymentFilter(search: string | undefined): Prisma.PaymentWhereInput {
  if (!search) return {}
  const number = Number(search.replace(/^OS[-\s]?/i, ''))
  return {
    order: {
      OR: [
        { customer: { name: { contains: search } } },
        ...(Number.isSafeInteger(number) && number > 0 && number <= 2_147_483_647 ? [{ number }] : []),
      ],
    },
  }
}

function pageMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
}

insightsRouter.get('/dashboard', requirePermission('dashboard:read'), async (req, res) => {
  const user = authUser(req)
  const range = await getDateRange(periodQuery.parse(req.query), 6)
  const data = await dashboard(range, {
    technicianId: user.role === 'TECHNICIAN' ? user.id : undefined,
    finance: user.role === 'ADMIN',
  })
  res.json({ data })
})

insightsRouter.get(
  '/payments',
  requireRole('ADMIN'),
  requirePermission('payments:read'),
  async (req, res) => {
    const query = paymentQuery.parse(req.query)
    const range = await getDateRange(query)
    const where = { ...paymentRange(range), ...paymentFilter(query.search), method: query.method }
    const skip = (query.page - 1) * query.pageSize
    const [rows, total] = await prisma.$transaction([
      prisma.payment.findMany({
        where,
        select: paymentColumns,
        orderBy: [{ [query.sortBy]: query.sortDir }, { id: query.sortDir }],
        skip,
        take: query.pageSize,
      }),
      prisma.payment.count({ where }),
    ])
    res.json({
      data: rows.map(({ amount, ...row }) => ({ ...row, amount: money(amount) })),
      meta: pageMeta(query.page, query.pageSize, total),
    })
  },
)

insightsRouter.get(
  '/reports/financial',
  requireRole('ADMIN'),
  requirePermission('reports:financial'),
  async (req, res) => {
    const range = await getDateRange(periodQuery.parse(req.query))
    const [summary, series] = await Promise.all([financialSummary(range), financialSeries(range)])
    res.json({ data: { period: { start: range.start, end: range.end }, summary, series } })
  },
)

insightsRouter.get('/reports/operations', requirePermission('reports:operational'), async (req, res) => {
  const range = await getDateRange(periodQuery.parse(req.query))
  const data = await operationalReport(range)
  res.json({ data: { period: { start: range.start, end: range.end }, ...data } })
})

function csvRow(values: (string | number | null | undefined)[]) {
  return (
    values
      .map((value) => {
        const cell = String(value ?? '')
        const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(cell) ? `'${cell}` : cell
        return `"${safe.replaceAll('"', '""')}"`
      })
      .join(';') + '\r\n'
  )
}

function orderNumber(number: number) {
  return `OS-${String(number).padStart(5, '0')}`
}

function csvResponse(res: Response, filename: string) {
  res.set({
    'Cache-Control': 'no-store',
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
  })
}

async function* csvChunks<T extends { id: string }>(
  bomAndHeader: string,
  fetch: (cursor: string | undefined) => Promise<T[]>,
  row: (value: T) => string,
) {
  let cursor: string | undefined
  yield bomAndHeader
  for (;;) {
    const rows = await fetch(cursor)
    if (!rows.length) return
    yield rows.map(row).join('')
    cursor = rows.at(-1)?.id
  }
}

insightsRouter.get(
  '/reports/financial.csv',
  requireRole('ADMIN'),
  requirePermission('reports:financial'),
  async (req, res) => {
    const query = paymentQuery.parse(req.query)
    const range = await getDateRange(query)
    const where = { ...paymentRange(range), ...paymentFilter(query.search), method: query.method }
    const date = new Intl.DateTimeFormat('pt-BR', {
      timeZone: range.zone,
      dateStyle: 'short',
      timeStyle: 'short',
    })
    const csv = csvChunks(
      '\uFEFF' +
        csvRow([
          'Ordem',
          'Cliente',
          'Forma de pagamento',
          'Valor (BRL)',
          'Recebido em',
          'Registrado por',
        ]),
      (cursor) =>
        prisma.payment.findMany({
          where,
          select: paymentColumns,
          orderBy: [{ [query.sortBy]: query.sortDir }, { id: query.sortDir }],
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: 250,
        }),
      (payment) =>
        csvRow([
          orderNumber(payment.order.number),
          payment.order.customer.name,
          paymentLabels[payment.method],
          money(payment.amount).replace('.', ','),
          date.format(payment.paidAt),
          payment.createdBy.name,
        ]),
    )
    csvResponse(res, 'pagamentos.csv')
    await pipeline(csv, res)
  },
)

insightsRouter.get(
  '/reports/operations.csv',
  requirePermission('reports:operational'),
  async (req, res) => {
    const query = reportQuery.parse(req.query)
    const range = await getDateRange(query)
    const date = new Intl.DateTimeFormat('pt-BR', {
      timeZone: range.zone,
      dateStyle: 'short',
      timeStyle: 'short',
    })
    const csv = csvChunks(
      '\uFEFF' + csvRow(['Ordem', 'Cliente', 'Técnico', 'Status', 'Abertura', 'Prazo', 'Conclusão']),
      (cursor) =>
        prisma.order.findMany({
          where: { ...orderRange(range), status: query.status },
          select: orderColumns,
          orderBy: [{ [query.sortBy]: query.sortDir }, { id: query.sortDir }],
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: 250,
        }),
      (order) =>
        csvRow([
          orderNumber(order.number),
          order.customer.name,
          order.technician?.name,
          statusLabels[order.status],
          date.format(order.createdAt),
          order.dueAt ? date.format(order.dueAt) : null,
          order.completedAt ? date.format(order.completedAt) : null,
        ]),
    )
    csvResponse(res, 'ordens-de-servico.csv')
    await pipeline(csv, res)
  },
)
