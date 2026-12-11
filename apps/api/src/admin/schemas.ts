import { z } from 'zod'
import { emailSchema, newPassword } from '../auth/schemas.js'
import { roles } from '../middleware/auth.js'

export const idSchema = z.cuid()
const nameSchema = z.string().trim().min(2).max(160)
const roleSchema = z.enum(roles)
const activeFilter = z.enum(['true', 'false']).transform((value) => value === 'true')
const direction = z.enum(['asc', 'desc']).default('desc')
const pagination = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}

export const usersQuery = z.strictObject({
  ...pagination,
  search: z.string().trim().max(160).optional(),
  role: roleSchema.optional(),
  active: activeFilter.optional(),
  sortBy: z.enum(['name', 'email', 'createdAt', 'updatedAt']).default('createdAt'),
  sortDir: direction,
})

export const auditQuery = z.strictObject({
  ...pagination,
  action: z.string().trim().max(60).optional(),
  entity: z.string().trim().max(60).optional(),
  actorId: idSchema.optional(),
  search: z.string().trim().max(160).optional(),
  sortDir: direction,
})

export const createUserSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  role: roleSchema,
  password: newPassword,
  active: z.boolean().default(true),
})

export const updateUserSchema = z
  .strictObject({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    role: roleSchema.optional(),
    active: z.boolean().optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, 'Informe pelo menos um campo para alterar.')

const nullableText = (length: number) =>
  z
    .string()
    .trim()
    .max(length)
    .transform((value) => value || null)
    .nullable()
    .optional()

export const settingsSchema = z
  .strictObject({
    name: nameSchema.optional(),
    document: nullableText(40),
    phone: nullableText(40),
    email: z
      .union([emailSchema, z.literal('').transform(() => null)])
      .nullable()
      .optional(),
    address: nullableText(500),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((value) => {
        try {
          new Intl.DateTimeFormat('pt-BR', { timeZone: value })
          return true
        } catch {
          return false
        }
      }, 'Informe um fuso horário válido.')
      .optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, 'Informe pelo menos um campo para alterar.')
