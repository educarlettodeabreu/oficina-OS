import type { Request } from 'express'
import type { Prisma, Service } from '@prisma/client'
import type { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'
import { writeAudit } from '../audit.js'
import { pageResult, paging } from './validation.js'
import { serializable } from './transaction.js'
import type {
  categoryBody,
  categoryPatch,
  categoryQuery,
  customerBody,
  customerPatch,
  customerQuery,
  equipmentBody,
  equipmentPatch,
  equipmentQuery,
  serviceBody,
  servicePatch,
  serviceQuery,
} from './catalog.schemas.js'

export const customerSummary = { id: true, name: true, archivedAt: true } as const
export const equipmentSummary = {
  id: true,
  type: true,
  brand: true,
  model: true,
  serialNumber: true,
} as const
const orderSummary = {
  id: true,
  number: true,
  status: true,
  priority: true,
  financialStatus: true,
  total: true,
  paid: true,
  createdAt: true,
  dueAt: true,
  completedAt: true,
} as const

function formatCustomerOrder<
  T extends Pick<Prisma.OrderGetPayload<{ select: typeof orderSummary }>, 'total' | 'paid'>,
>(order: T) {
  return {
    ...order,
    total: order.total.toFixed(2),
    paid: order.paid.toFixed(2),
    pending: order.total.minus(order.paid).toFixed(2),
  }
}

export async function requireCustomer(tx: Prisma.TransactionClient, id: string, active = false) {
  const customer = await tx.customer.findUnique({
    where: { id },
    select: { id: true, archivedAt: true },
  })
  if (!customer) throw new HttpError(404, 'Cliente não encontrado.', 'CUSTOMER_NOT_FOUND')
  if (active && customer.archivedAt) {
    throw new HttpError(409, 'O cliente está arquivado.', 'CUSTOMER_ARCHIVED')
  }
  return customer
}

export async function listCustomers(query: z.infer<typeof customerQuery>) {
  const { search, archived, sortBy = 'name', sortDir = 'asc' } = query
  const document = search?.toUpperCase().replace(/[.\s/-]/g, '')
  const where: Prisma.CustomerWhereInput = {
    archivedAt: archived ? { not: null } : null,
    OR: search
      ? [
          { name: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
          ...(document ? [{ document: { contains: document } }] : []),
        ]
      : undefined,
  }
  const [data, total] = await prisma.$transaction([
    prisma.customer.findMany({
      where,
      ...paging(query),
      orderBy: [{ [sortBy]: sortDir }, { id: 'asc' }],
      include: { _count: { select: { equipment: true, orders: true } } },
    }),
    prisma.customer.count({ where }),
  ])
  return pageResult(data, total, query)
}

export async function getCustomer(id: string) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      equipment: { take: 10, orderBy: { createdAt: 'desc' } },
      orders: {
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: { ...orderSummary, equipment: { select: equipmentSummary } },
      },
      _count: { select: { equipment: true, orders: true } },
    },
  })
  if (!customer) throw new HttpError(404, 'Cliente não encontrado.', 'CUSTOMER_NOT_FOUND')
  return { ...customer, orders: customer.orders.map(formatCustomerOrder) }
}

export async function createCustomer(req: Request, data: z.infer<typeof customerBody>) {
  return serializable(async (tx) => {
    const customer = await tx.customer.create({ data })
    await writeAudit(tx, req, { action: 'CREATED', entity: 'CUSTOMER', entityId: customer.id })
    return customer
  })
}

export async function updateCustomer(req: Request, id: string, input: z.infer<typeof customerPatch>) {
  return serializable(async (tx) => {
    const current = await requireCustomer(tx, id)
    const { archived, ...fields } = input
    const archivedAt =
      archived === undefined ? undefined : archived ? (current.archivedAt ?? new Date()) : null
    const customer = await tx.customer.update({ where: { id }, data: { ...fields, archivedAt } })
    await writeAudit(tx, req, {
      action:
        archived === undefined || Boolean(current.archivedAt) === archived
          ? 'UPDATED'
          : archived
            ? 'ARCHIVED'
            : 'RESTORED',
      entity: 'CUSTOMER',
      entityId: id,
      metadata: { fields: Object.keys(input) },
    })
    return customer
  })
}

export async function archiveCustomer(req: Request, id: string) {
  await serializable(async (tx) => {
    const customer = await requireCustomer(tx, id)
    if (customer.archivedAt) return
    await tx.customer.update({ where: { id }, data: { archivedAt: new Date() } })
    await writeAudit(tx, req, { action: 'ARCHIVED', entity: 'CUSTOMER', entityId: id })
  })
}

export async function listEquipment(query: z.infer<typeof equipmentQuery>) {
  const { search, type, customerId, sortBy = 'createdAt', sortDir = 'desc' } = query
  const where: Prisma.EquipmentWhereInput = {
    customerId,
    type: type ? { equals: type } : undefined,
    OR: search
      ? [
          { type: { contains: search } },
          { brand: { contains: search } },
          { model: { contains: search } },
          { serialNumber: { contains: search } },
          { customer: { name: { contains: search } } },
        ]
      : undefined,
  }
  const [data, total] = await prisma.$transaction([
    prisma.equipment.findMany({
      where,
      ...paging(query),
      orderBy: [{ [sortBy]: sortDir }, { id: 'asc' }],
      include: {
        customer: { select: customerSummary },
        _count: { select: { orders: true } },
      },
    }),
    prisma.equipment.count({ where }),
  ])
  return pageResult(data, total, query)
}

export async function getEquipment(id: string) {
  const equipment = await prisma.equipment.findUnique({
    where: { id },
    include: {
      customer: { select: customerSummary },
      orders: { take: 10, orderBy: { createdAt: 'desc' }, select: orderSummary },
      _count: { select: { orders: true } },
    },
  })
  if (!equipment) throw new HttpError(404, 'Equipamento não encontrado.', 'EQUIPMENT_NOT_FOUND')
  return { ...equipment, orders: equipment.orders.map(formatCustomerOrder) }
}

export async function createEquipment(req: Request, data: z.infer<typeof equipmentBody>) {
  return serializable(async (tx) => {
    await requireCustomer(tx, data.customerId, true)
    const equipment = await tx.equipment.create({
      data,
      include: { customer: { select: customerSummary } },
    })
    await writeAudit(tx, req, { action: 'CREATED', entity: 'EQUIPMENT', entityId: equipment.id })
    return equipment
  })
}

export async function updateEquipment(req: Request, id: string, data: z.infer<typeof equipmentPatch>) {
  return serializable(async (tx) => {
    const current = await tx.equipment.findUnique({
      where: { id },
      select: { customerId: true, _count: { select: { orders: true } } },
    })
    if (!current) throw new HttpError(404, 'Equipamento não encontrado.', 'EQUIPMENT_NOT_FOUND')
    if (data.customerId && data.customerId !== current.customerId) {
      if (current._count.orders > 0) {
        throw new HttpError(
          409,
          'O proprietário não pode ser alterado quando há ordens vinculadas.',
          'EQUIPMENT_HAS_HISTORY',
        )
      }
      await requireCustomer(tx, data.customerId, true)
    }
    const equipment = await tx.equipment.update({
      where: { id },
      data,
      include: { customer: { select: customerSummary } },
    })
    await writeAudit(tx, req, {
      action: 'UPDATED',
      entity: 'EQUIPMENT',
      entityId: id,
      metadata: { fields: Object.keys(data) },
    })
    return equipment
  })
}

export async function listCategories(query: z.infer<typeof categoryQuery>) {
  const { search, active, sortBy = 'name', sortDir = 'asc' } = query
  const where: Prisma.CategoryWhereInput = {
    active,
    OR: search ? [{ name: { contains: search } }, { description: { contains: search } }] : undefined,
  }
  const [data, total] = await prisma.$transaction([
    prisma.category.findMany({
      where,
      ...paging(query),
      orderBy: [{ [sortBy]: sortDir }, { id: 'asc' }],
      include: { _count: { select: { services: true } } },
    }),
    prisma.category.count({ where }),
  ])
  return pageResult(data, total, query)
}

export async function getCategory(id: string, tx: Prisma.TransactionClient = prisma) {
  const category = await tx.category.findUnique({ where: { id } })
  if (!category) throw new HttpError(404, 'Categoria não encontrada.', 'CATEGORY_NOT_FOUND')
  return category
}

export async function createCategory(req: Request, data: z.infer<typeof categoryBody>) {
  return serializable(async (tx) => {
    const category = await tx.category.create({ data })
    await writeAudit(tx, req, { action: 'CREATED', entity: 'CATEGORY', entityId: category.id })
    return category
  })
}

export async function updateCategory(req: Request, id: string, data: z.infer<typeof categoryPatch>) {
  return serializable(async (tx) => {
    const current = await getCategory(id, tx)
    if (data.active === false && current.active) {
      const linked = await tx.service.count({ where: { categoryId: id, active: true } })
      if (linked > 0) {
        throw new HttpError(
          409,
          'Desative os serviços ativos antes de desativar a categoria.',
          'CATEGORY_IN_USE',
        )
      }
    }
    const category = await tx.category.update({ where: { id }, data })
    await writeAudit(tx, req, {
      action: data.active === false && current.active ? 'DEACTIVATED' : 'UPDATED',
      entity: 'CATEGORY',
      entityId: id,
      metadata: { fields: Object.keys(data) },
    })
    return category
  })
}

export async function listServices(query: z.infer<typeof serviceQuery>) {
  const { search, categoryId, active, sortBy = 'name', sortDir = 'asc' } = query
  const where: Prisma.ServiceWhereInput = {
    categoryId,
    active,
    OR: search
      ? [
          { name: { contains: search } },
          { description: { contains: search } },
          { category: { name: { contains: search } } },
        ]
      : undefined,
  }
  const [data, total] = await prisma.$transaction([
    prisma.service.findMany({
      where,
      ...paging(query),
      orderBy: [{ [sortBy]: sortDir }, { id: 'asc' }],
      include: { category: true },
    }),
    prisma.service.count({ where }),
  ])
  return pageResult(data.map(formatService), total, query)
}

function formatService<T extends Pick<Service, 'price'>>(service: T) {
  return { ...service, price: service.price.toFixed(2) }
}

export async function getService(id: string) {
  const service = await prisma.service.findUnique({ where: { id }, include: { category: true } })
  if (!service) throw new HttpError(404, 'Serviço não encontrado.', 'SERVICE_NOT_FOUND')
  return formatService(service)
}

async function requireCategoryForService(tx: Prisma.TransactionClient, id: string, active: boolean) {
  const category = await getCategory(id, tx)
  if (active && !category.active) {
    throw new HttpError(409, 'Um serviço ativo precisa de uma categoria ativa.', 'CATEGORY_INACTIVE')
  }
}

export async function createService(req: Request, data: z.infer<typeof serviceBody>) {
  return serializable(async (tx) => {
    await requireCategoryForService(tx, data.categoryId, data.active ?? true)
    const service = await tx.service.create({ data, include: { category: true } })
    await writeAudit(tx, req, { action: 'CREATED', entity: 'SERVICE', entityId: service.id })
    return formatService(service)
  })
}

export async function updateService(req: Request, id: string, data: z.infer<typeof servicePatch>) {
  return serializable(async (tx) => {
    const current = await tx.service.findUnique({ where: { id } })
    if (!current) throw new HttpError(404, 'Serviço não encontrado.', 'SERVICE_NOT_FOUND')
    await requireCategoryForService(
      tx,
      data.categoryId ?? current.categoryId,
      data.active ?? current.active,
    )
    const service = await tx.service.update({ where: { id }, data, include: { category: true } })
    await writeAudit(tx, req, {
      action: data.active === false && current.active ? 'DEACTIVATED' : 'UPDATED',
      entity: 'SERVICE',
      entityId: id,
      metadata: { fields: Object.keys(data) },
    })
    return formatService(service)
  })
}
