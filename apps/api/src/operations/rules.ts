import { OrderStatus, Prisma } from '@prisma/client'
import { HttpError } from '../errors.js'

const maxMoney = new Prisma.Decimal('9999999999.99')

interface PriceInput {
  quantity: number
  unitPrice: Prisma.Decimal.Value
  discount?: Prisma.Decimal.Value
}

function validateAmount(value: Prisma.Decimal) {
  if (!value.isFinite() || value.isNegative() || value.decimalPlaces() > 2 || value.gt(maxMoney)) {
    throw new HttpError(400, 'O valor monetário informado é inválido.', 'INVALID_AMOUNT')
  }
}

export function calculateOrderTotal(lines: PriceInput[], discount: Prisma.Decimal.Value = 0) {
  const orderDiscount = new Prisma.Decimal(discount)
  validateAmount(orderDiscount)

  const items = lines.map((line) => {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 9999) {
      throw new HttpError(400, 'A quantidade do item deve estar entre 1 e 9999.', 'INVALID_QUANTITY')
    }

    const unitPrice = new Prisma.Decimal(line.unitPrice)
    const itemDiscount = new Prisma.Decimal(line.discount ?? 0)
    validateAmount(unitPrice)
    validateAmount(itemDiscount)
    const itemTotal = unitPrice.mul(line.quantity).minus(itemDiscount)
    if (itemTotal.isNegative()) {
      throw new HttpError(400, 'O desconto do item excede seu valor.', 'INVALID_DISCOUNT')
    }
    validateAmount(itemTotal)
    return itemTotal
  })

  const subtotal = items.reduce((sum, item) => sum.plus(item), new Prisma.Decimal(0))
  validateAmount(subtotal)
  const total = subtotal.minus(orderDiscount)
  if (total.isNegative()) {
    throw new HttpError(400, 'O desconto da ordem excede o subtotal.', 'INVALID_DISCOUNT')
  }

  return { subtotal, total, items }
}

export function calculateFinancialStatus(total: Prisma.Decimal.Value, paid: Prisma.Decimal.Value) {
  const amount = new Prisma.Decimal(total)
  const received = new Prisma.Decimal(paid)
  validateAmount(amount)
  validateAmount(received)
  if (received.gt(amount)) {
    throw new HttpError(409, 'O valor recebido ultrapassa o total da ordem.', 'OVERPAYMENT')
  }
  if (received.eq(amount)) return 'PAID'
  return received.isZero() ? 'PENDING' : 'PARTIAL'
}

export const transitions: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  OPEN: ['DIAGNOSIS', 'CANCELED'],
  DIAGNOSIS: ['AWAITING_APPROVAL', 'CANCELED'],
  AWAITING_APPROVAL: ['DIAGNOSIS', 'APPROVED', 'CANCELED'],
  APPROVED: ['IN_PROGRESS', 'CANCELED'],
  IN_PROGRESS: ['AWAITING_PARTS', 'COMPLETED', 'CANCELED'],
  AWAITING_PARTS: ['IN_PROGRESS', 'CANCELED'],
  COMPLETED: ['DELIVERED'],
  DELIVERED: [],
  CANCELED: [],
}

const technicalStatuses: OrderStatus[] = [
  'DIAGNOSIS',
  'AWAITING_APPROVAL',
  'IN_PROGRESS',
  'AWAITING_PARTS',
  'COMPLETED',
]

export function assertTransition(current: OrderStatus, next: OrderStatus, role = 'ADMIN') {
  if (role === 'TECHNICIAN' && !technicalStatuses.includes(next)) {
    throw new HttpError(403, 'Seu perfil não pode aplicar este status.', 'TRANSITION_FORBIDDEN')
  }
  if (!transitions[current].includes(next)) {
    throw new HttpError(409, 'A transição de status não é permitida.', 'INVALID_TRANSITION')
  }
}

export const terminalStatuses: OrderStatus[] = ['COMPLETED', 'DELIVERED', 'CANCELED']
