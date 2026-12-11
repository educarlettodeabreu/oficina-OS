import type { Request } from 'express'
import { Prisma, type Order, type OrderItem, type Payment } from '@prisma/client'
import type { z } from 'zod'
import { writeAudit } from '../audit.js'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'
import { timeZoneRange } from '../insights/period.js'
import { authUser, hasPermission } from '../middleware/auth.js'
import { customerSummary, equipmentSummary, requireCustomer } from './catalog.service.js'
import type {
  orderBody,
  orderPatch,
  orderQuery,
  orderStatusBody,
  paymentBody,
} from './orders.schemas.js'
import {
  assertTransition,
  calculateFinancialStatus,
  calculateOrderTotal,
  terminalStatuses,
} from './rules.js'
import { serializable } from './transaction.js'
import { pageResult, paging, type PageQuery } from './validation.js'

type OrderBody = z.infer<typeof orderBody>
type OrderPatch = z.infer<typeof orderPatch>
type OrderActor = ReturnType<typeof authUser>
type Items = NonNullable<OrderBody['items']>
type MoneyFields = 'discount' | 'subtotal' | 'total' | 'paid' | 'financialStatus'

const person = { id: true, name: true } as const
const summary = {
  customer: { select: customerSummary },
  equipment: { select: equipmentSummary },
  technician: { select: person },
} as const
const historyInclude = { actor: { select: person } } as const
const paymentSelect = {
  id: true,
  orderId: true,
  amount: true,
  method: true,
  paidAt: true,
  notes: true,
  createdById: true,
  createdAt: true,
  createdBy: { select: person },
} as const
const listSelect = {
  ...summary,
  id: true,
  number: true,
  customerId: true,
  equipmentId: true,
  technicianId: true,
  problem: true,
  priority: true,
  status: true,
  discount: true,
  subtotal: true,
  total: true,
  paid: true,
  financialStatus: true,
  dueAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const

function financialAccess(user: OrderActor) {
  return hasPermission(user, 'orders:financial')
}

function orderScope(user: OrderActor): Prisma.OrderWhereInput {
  return user.role === 'TECHNICIAN' ? { technicianId: user.id } : {}
}

function orderNotFound() {
  return new HttpError(404, 'Ordem de serviço não encontrada.', 'ORDER_NOT_FOUND')
}

function formatOrder<T extends Pick<Order, MoneyFields> & Partial<Pick<Order, 'internalNotes'>>>(
  order: T,
  finance: boolean,
) {
  const { discount, subtotal, total, paid, financialStatus, internalNotes, ...safe } = order
  return {
    ...safe,
    ...(finance && {
      discount: discount.toFixed(2),
      subtotal: subtotal.toFixed(2),
      total: total.toFixed(2),
      paid: paid.toFixed(2),
      pending: total.minus(paid).toFixed(2),
      financialStatus,
      internalNotes,
    }),
  }
}

function formatItem(item: OrderItem, finance: boolean) {
  const { unitPrice, total, discount, ...safe } = item
  return {
    ...safe,
    ...(finance && {
      unitPrice: unitPrice.toFixed(2),
      total: total.toFixed(2),
      discount: discount.toFixed(2),
    }),
  }
}

function formatPayment<T extends Pick<Payment, 'amount'>>(payment: T) {
  return { ...payment, amount: payment.amount.toFixed(2) }
}

export async function listOrders(req: Request, query: z.infer<typeof orderQuery>) {
  const user = authUser(req)
  const finance = financialAccess(user)
  const {
    customerId,
    equipmentId,
    technicianId,
    status,
    priority,
    financialStatus,
    start,
    end,
    overdue,
    search,
    sortBy = 'createdAt',
    sortDir = 'desc',
  } = query

  if (!finance && (financialStatus || sortBy === 'total')) {
    throw new HttpError(403, 'Seu perfil não pode consultar valores das ordens.', 'FINANCE_FORBIDDEN')
  }

  let createdAt: Prisma.DateTimeFilter | undefined
  if (start || end) {
    const settings = await prisma.companySettings.findUnique({
      where: { id: 'company' },
      select: { timezone: true },
    })
    createdAt = timeZoneRange(start, end, settings?.timezone)
  }

  const searchNumber = search?.match(/^(?:os[ -]*)?#?\s*0*(\d+)$/i)
  const number = searchNumber ? Number(searchNumber[1]) : 0
  const now = new Date()
  const filters: Prisma.OrderWhereInput[] = [
    orderScope(user),
    { customerId, equipmentId, technicianId, status, priority, financialStatus, createdAt },
  ]
  if (search) {
    filters.push({
      OR: [
        ...(number > 0 && number <= 2_147_483_647 ? [{ number }] : []),
        { customer: { name: { contains: search } } },
        { equipment: { type: { contains: search } } },
        { equipment: { model: { contains: search } } },
        { problem: { contains: search } },
      ],
    })
  }
  if (overdue !== undefined) {
    filters.push(
      overdue
        ? { dueAt: { lt: now }, status: { notIn: terminalStatuses } }
        : { OR: [{ dueAt: null }, { dueAt: { gte: now } }, { status: { in: terminalStatuses } }] },
    )
  }

  const where: Prisma.OrderWhereInput = { AND: filters }
  const [data, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      ...paging(query),
      orderBy: [{ [sortBy]: sortDir }, { number: 'desc' }],
      select: listSelect,
    }),
    prisma.order.count({ where }),
  ])
  return pageResult(
    data.map((order) => formatOrder(order, finance)),
    total,
    query,
  )
}

export async function getOrder(req: Request, id: string, tx: Prisma.TransactionClient = prisma) {
  const user = authUser(req)
  const finance = financialAccess(user)
  const order = await tx.order.findFirst({
    where: { id, ...orderScope(user) },
    include: {
      ...summary,
      items: { orderBy: { id: 'asc' } },
      history: {
        where: finance ? undefined : { action: { not: 'PAYMENT_RECORDED' } },
        include: historyInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 100,
      },
      payments: finance
        ? { select: paymentSelect, orderBy: [{ paidAt: 'desc' }, { id: 'desc' }], take: 100 }
        : false,
    },
  })
  if (!order) throw orderNotFound()

  const { items, history, payments, ...main } = order
  return {
    ...formatOrder(main, finance),
    items: items.map((item) => formatItem(item, finance)),
    history,
    ...(finance && { payments: payments.map(formatPayment) }),
  }
}

async function editableOrder(tx: Prisma.TransactionClient, id: string, user: OrderActor) {
  const order = await tx.order.findFirst({
    where: { id, ...orderScope(user) },
    include: { items: true },
  })
  if (!order) throw orderNotFound()
  if (terminalStatuses.includes(order.status)) {
    throw new HttpError(409, 'A ordem não pode mais ser editada.', 'ORDER_LOCKED')
  }
  return order
}

async function checkEquipment(tx: Prisma.TransactionClient, customerId: string, id: string) {
  const equipment = await tx.equipment.findUnique({ where: { id }, select: { customerId: true } })
  if (!equipment) throw new HttpError(404, 'Equipamento não encontrado.', 'EQUIPMENT_NOT_FOUND')
  if (equipment.customerId !== customerId) {
    throw new HttpError(
      400,
      'O equipamento não pertence ao cliente selecionado.',
      'EQUIPMENT_CUSTOMER_MISMATCH',
    )
  }
}

async function checkTechnician(tx: Prisma.TransactionClient, id: string) {
  const technician = await tx.user.findFirst({
    where: { id, active: true, role: { name: 'TECHNICIAN' } },
    select: { id: true },
  })
  if (!technician) {
    throw new HttpError(400, 'Selecione um técnico ativo.', 'INVALID_TECHNICIAN')
  }
}

async function prepareItems(
  tx: Prisma.TransactionClient,
  inputs: Items,
  previousItems: OrderItem[],
  discount: Prisma.Decimal.Value,
) {
  const existing = new Map(previousItems.map((item) => [item.serviceId, item]))
  const submitted = await tx.service.findMany({
    where: { id: { in: inputs.map((item) => item.serviceId).filter((id) => !existing.has(id)) } },
    include: { category: { select: { active: true } } },
  })
  const catalog = new Map(submitted.map((item) => [item.id, item]))
  const lines = inputs.map((item) => {
    const previous = existing.get(item.serviceId)
    if (item.id && item.id !== previous?.id) {
      throw new HttpError(400, 'O item informado não pertence a esta ordem.', 'INVALID_ORDER_ITEM')
    }
    const service = catalog.get(item.serviceId)
    const activeService = service?.active && service.category.active ? service : null
    const snapshot = previous ?? activeService
    if (!snapshot) {
      throw new HttpError(
        400,
        'Um dos serviços selecionados não está disponível.',
        'SERVICE_UNAVAILABLE',
      )
    }
    const previousPrice = 'unitPrice' in snapshot ? snapshot.unitPrice : snapshot.price
    return {
      id: previous?.id,
      serviceId: item.serviceId,
      name: snapshot.name,
      quantity: item.quantity,
      unitPrice: new Prisma.Decimal(item.unitPrice ?? previousPrice),
      discount: new Prisma.Decimal(item.discount ?? previous?.discount ?? 0),
      executed: item.executed ?? previous?.executed ?? false,
    }
  })
  const amounts = calculateOrderTotal(lines, discount)
  const items = lines.map((item, index) => ({ ...item, total: amounts.items[index] }))
  return { subtotal: amounts.subtotal, total: amounts.total, items }
}

function writeHistory(
  tx: Prisma.TransactionClient,
  id: string,
  user: OrderActor,
  action: string,
  change: {
    fromStatus?: Order['status']
    toStatus?: Order['status']
    details?: Prisma.InputJsonValue
  } = {},
) {
  return tx.orderHistory.create({ data: { actorId: user.id, orderId: id, action, ...change } })
}

export async function createOrder(req: Request, input: OrderBody) {
  const user = authUser(req)
  const { items: submittedItems, discount = '0', ...fields } = input

  return serializable(async (tx) => {
    await requireCustomer(tx, fields.customerId, true)
    if (fields.equipmentId) await checkEquipment(tx, fields.customerId, fields.equipmentId)
    if (fields.technicianId) await checkTechnician(tx, fields.technicianId)
    const { items, subtotal, total } = await prepareItems(tx, submittedItems ?? [], [], discount)
    const order = await tx.order.create({
      data: {
        ...fields,
        discount,
        subtotal,
        total,
        financialStatus: calculateFinancialStatus(total, 0),
        items: { create: items },
      },
    })
    await writeHistory(tx, order.id, user, 'CREATED', { toStatus: 'OPEN' })
    await writeAudit(tx, req, {
      action: 'CREATED',
      entity: 'ORDER',
      entityId: order.id,
      metadata: { number: order.number },
    })
    return getOrder(req, order.id, tx)
  })
}

const technicalFields = new Set(['diagnosis', 'technicalNotes', 'executedItemIds'])

export async function updateOrder(req: Request, id: string, input: OrderPatch) {
  const user = authUser(req)
  const touched = Object.keys(input)
  if (user.role === 'TECHNICIAN' && touched.some((key) => !technicalFields.has(key))) {
    throw new HttpError(
      403,
      'Seu perfil pode editar apenas os campos técnicos.',
      'ORDER_FIELDS_FORBIDDEN',
    )
  }

  return serializable(async (tx) => {
    const order = await editableOrder(tx, id, user)
    const { items: suppliedItems, executedItemIds, discount, ...fields } = input
    const customerId = fields.customerId ?? order.customerId
    const equipmentId = fields.equipmentId === undefined ? order.equipmentId : fields.equipmentId
    if (customerId !== order.customerId) await requireCustomer(tx, customerId, true)
    if (equipmentId && (equipmentId !== order.equipmentId || customerId !== order.customerId)) {
      await checkEquipment(tx, customerId, equipmentId)
    }
    if (fields.technicianId && fields.technicianId !== order.technicianId) {
      await checkTechnician(tx, fields.technicianId)
    }

    const data: Prisma.OrderUncheckedUpdateInput = fields
    if (suppliedItems !== undefined) {
      const plan = await prepareItems(tx, suppliedItems, order.items, discount ?? order.discount)
      const retainedIds = new Set(plan.items.map((item) => item.id))
      data.items = {
        deleteMany: {
          id: { in: order.items.filter((item) => !retainedIds.has(item.id)).map((item) => item.id) },
        },
        create: plan.items.filter((item) => !item.id),
        update: plan.items
          .filter((item): item is typeof item & { id: string } => item.id !== undefined)
          .map(({ id: itemId, ...values }) => ({ where: { id: itemId }, data: values })),
      }
      data.subtotal = plan.subtotal
      data.total = plan.total
      data.discount = discount ?? order.discount
      data.financialStatus = calculateFinancialStatus(plan.total, order.paid)
    } else if (discount !== undefined) {
      const amounts = calculateOrderTotal(order.items, discount)
      data.discount = discount
      data.subtotal = amounts.subtotal
      data.total = amounts.total
      data.financialStatus = calculateFinancialStatus(amounts.total, order.paid)
    }

    if (executedItemIds !== undefined) {
      if (order.status !== 'IN_PROGRESS' && order.status !== 'AWAITING_PARTS') {
        throw new HttpError(
          409,
          'A execução de itens só pode ser marcada durante o atendimento.',
          'ITEM_EXECUTION_LOCKED',
        )
      }
      const executed = new Set(executedItemIds)
      const items = new Set(order.items.map((item) => item.id))
      if (executedItemIds.some((itemId) => !items.has(itemId))) {
        throw new HttpError(
          400,
          'Um dos itens informados não pertence a esta ordem.',
          'INVALID_ORDER_ITEM',
        )
      }
      data.items = {
        update: order.items
          .filter((item) => item.executed !== executed.has(item.id))
          .map((item) => ({ where: { id: item.id }, data: { executed: executed.has(item.id) } })),
      }
    }

    if (touched.length > 0) {
      await tx.order.update({ where: { id }, data })
      await writeHistory(tx, id, user, 'UPDATED', { details: { fields: touched } })
      await writeAudit(tx, req, {
        action: 'UPDATED',
        entity: 'ORDER',
        entityId: id,
        metadata: { number: order.number, fields: touched },
      })
    }
    return getOrder(req, id, tx)
  })
}

export async function changeOrderStatus(
  req: Request,
  id: string,
  input: z.infer<typeof orderStatusBody>,
) {
  const user = authUser(req)
  const { status, reason } = input
  return serializable(async (tx) => {
    const order = await tx.order.findFirst({ where: { id, ...orderScope(user) } })
    if (!order) throw orderNotFound()
    assertTransition(order.status, status, user.role)
    if (status === 'CANCELED' && order.paid.gt(0)) {
      throw new HttpError(
        409,
        'A ordem possui pagamentos registrados e não pode ser cancelada.',
        'ORDER_HAS_PAYMENTS',
      )
    }

    const now = new Date()
    await tx.order.update({
      where: { id },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? now : undefined,
        deliveredAt: status === 'DELIVERED' ? now : undefined,
        canceledAt: status === 'CANCELED' ? now : undefined,
        cancellationReason: status === 'CANCELED' ? reason : undefined,
      },
    })
    const change = { fromStatus: order.status, toStatus: status }
    await writeHistory(tx, id, user, 'STATUS_CHANGED', {
      ...change,
      details: reason ? { reason } : undefined,
    })
    await writeAudit(tx, req, {
      action: 'STATUS_CHANGED',
      entity: 'ORDER',
      entityId: id,
      metadata: { number: order.number, ...change },
    })
    return getOrder(req, id, tx)
  })
}

export async function listOrderHistory(req: Request, id: string, query: PageQuery) {
  const user = authUser(req)
  const order = await prisma.order.findFirst({
    where: { id, ...orderScope(user) },
    select: { id: true },
  })
  if (!order) throw orderNotFound()
  const where: Prisma.OrderHistoryWhereInput = {
    orderId: id,
    action: financialAccess(user) ? undefined : { not: 'PAYMENT_RECORDED' },
  }
  const [data, total] = await prisma.$transaction([
    prisma.orderHistory.findMany({
      where,
      ...paging(query),
      include: historyInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.orderHistory.count({ where }),
  ])
  return pageResult(data, total, query)
}

export async function listOrderPayments(req: Request, id: string, query: PageQuery) {
  const user = authUser(req)
  const order = await prisma.order.findFirst({
    where: { id, ...orderScope(user) },
    select: { id: true },
  })
  if (!order) throw orderNotFound()
  const where: Prisma.PaymentWhereInput = { orderId: id }
  const [data, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      ...paging(query),
      select: paymentSelect,
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.payment.count({ where }),
  ])
  return pageResult(data.map(formatPayment), total, query)
}

export async function recordPayment(req: Request, id: string, input: z.infer<typeof paymentBody>) {
  const user = authUser(req)
  const amount = new Prisma.Decimal(input.amount)
  const paidAt = input.paidAt ?? new Date()
  if (paidAt.getTime() > Date.now() + 60_000) {
    throw new HttpError(400, 'A data do pagamento não pode estar no futuro.', 'INVALID_PAYMENT_DATE')
  }
  return serializable(async (tx) => {
    const order = await tx.order.findFirst({ where: { id, ...orderScope(user) } })
    if (!order) throw orderNotFound()
    const existing = await tx.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: paymentSelect,
    })
    if (existing) {
      if (
        existing.orderId !== id ||
        existing.createdById !== user.id ||
        !existing.amount.eq(amount) ||
        existing.method !== input.method ||
        existing.notes !== (input.notes ?? null) ||
        (input.paidAt && existing.paidAt.getTime() !== paidAt.getTime())
      ) {
        throw new HttpError(
          409,
          'A chave do pagamento já foi usada em outro registro.',
          'IDEMPOTENCY_CONFLICT',
        )
      }
      return { payment: formatPayment(existing), created: false }
    }
    if (order.status === 'CANCELED') {
      throw new HttpError(409, 'A ordem cancelada não pode receber pagamentos.', 'ORDER_CANCELED')
    }
    const paid = order.paid.plus(amount)
    if (paid.gt(order.total)) {
      throw new HttpError(409, 'O pagamento excede o valor pendente.', 'OVERPAYMENT')
    }

    const payment = await tx.payment.create({
      data: {
        orderId: id,
        createdById: user.id,
        amount,
        method: input.method,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
        paidAt,
      },
      select: paymentSelect,
    })
    await tx.order.update({
      where: { id },
      data: { paid, financialStatus: calculateFinancialStatus(order.total, paid) },
    })
    await writeHistory(tx, id, user, 'PAYMENT_RECORDED', { details: { paymentId: payment.id } })
    await writeAudit(tx, req, {
      action: 'PAYMENT_RECORDED',
      entity: 'ORDER',
      entityId: id,
      metadata: { number: order.number, paymentId: payment.id },
    })
    return { payment: formatPayment(payment), created: true }
  })
}
