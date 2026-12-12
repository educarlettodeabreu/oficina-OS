import { MIN_PASSWORD_LENGTH } from '@ordem/shared'
import { z } from 'zod'

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email())
const bcryptLength = (password: string) => Buffer.byteLength(password, 'utf8') <= 72
const boundedPassword = z.string().max(72)
export const existingPassword = boundedPassword
  .min(1)
  .refine(bcryptLength, 'A senha deve ter até 72 bytes.')
export const newPassword = boundedPassword
  .min(MIN_PASSWORD_LENGTH, `Use uma senha com pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  .refine(bcryptLength, 'A senha deve ter até 72 bytes.')

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: existingPassword,
})

export const changePasswordSchema = z
  .strictObject({
    currentPassword: existingPassword,
    newPassword,
  })
  .refine((input) => input.currentPassword !== input.newPassword, {
    path: ['newPassword'],
    message: 'A nova senha deve ser diferente da senha atual.',
  })
