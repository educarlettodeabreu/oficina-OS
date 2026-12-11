import { z } from 'zod'
import { idSchema, moneySchema, nameSchema, optionalText, pageQuery, queryFlag } from './validation.js'

function validDocument(document: string) {
  if (/^(\d)\1+$/.test(document)) return false
  if (/^\d{11}$/.test(document)) {
    const digit = (length: number) => {
      const sum = [...document.slice(0, length)].reduce(
        (total, part, index) => total + Number(part) * (length + 1 - index),
        0,
      )
      return ((sum * 10) % 11) % 10
    }
    return digit(9) === Number(document[9]) && digit(10) === Number(document[10])
  }
  if (!/^[A-Z0-9]{12}\d{2}$/.test(document)) return false
  const digit = (weights: number[]) => {
    const sum = weights.reduce(
      (total, weight, index) => total + (document.charCodeAt(index) - 48) * weight,
      0,
    )
    const remainder = sum % 11
    return remainder < 2 ? 0 : 11 - remainder
  }
  return (
    digit([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(document[12]) &&
    digit([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(document[13])
  )
}

export const customerBody = z.strictObject({
  name: nameSchema,
  document: optionalText(32)
    .transform((value) => value?.toUpperCase().replace(/[.\s/-]/g, '') ?? value)
    .refine((value) => value == null || validDocument(value), 'Informe um CPF ou CNPJ válido.'),
  phone: optionalText(40).refine(
    (value) =>
      value == null || (/^[+\d().\s-]+$/.test(value) && /^\d{8,15}$/.test(value.replace(/\D/g, ''))),
    'Informe um telefone válido.',
  ),
  email: optionalText(254).refine((value) => value == null || z.email().safeParse(value).success, {
    message: 'Informe um e-mail válido.',
  }),
  address: optionalText(500),
  notes: optionalText(4000),
})

export const customerPatch = customerBody.partial().extend({ archived: z.boolean().optional() })

export const customerQuery = pageQuery.extend({
  archived: queryFlag.optional(),
  sortBy: z.enum(['name', 'createdAt', 'updatedAt']).optional(),
})

export const equipmentBody = z.strictObject({
  customerId: idSchema,
  type: z.string().trim().min(2).max(120),
  brand: optionalText(120),
  model: optionalText(120),
  serialNumber: optionalText(120),
  description: optionalText(2000),
  condition: optionalText(2000),
  notes: optionalText(4000),
})

export const equipmentPatch = equipmentBody.partial()

export const equipmentQuery = pageQuery.extend({
  customerId: idSchema.optional(),
  type: z.string().trim().min(1).max(120).optional(),
  sortBy: z.enum(['type', 'brand', 'createdAt', 'updatedAt']).optional(),
})

export const categoryBody = z.strictObject({
  name: nameSchema,
  description: optionalText(2000),
  active: z.boolean().optional(),
})

export const categoryPatch = categoryBody.partial()

export const categoryQuery = pageQuery.extend({
  active: queryFlag.optional(),
  sortBy: z.enum(['name', 'createdAt', 'updatedAt']).optional(),
})

export const serviceBody = z.strictObject({
  categoryId: idSchema,
  name: nameSchema,
  description: optionalText(2000),
  price: moneySchema,
  estimatedMinutes: z.number().int().positive().max(525_600).nullish(),
  active: z.boolean().optional(),
})

export const servicePatch = serviceBody.partial()

export const serviceQuery = pageQuery.extend({
  categoryId: idSchema.optional(),
  active: queryFlag.optional(),
  sortBy: z.enum(['name', 'price', 'createdAt', 'updatedAt']).optional(),
})
