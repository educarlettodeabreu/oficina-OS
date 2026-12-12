import { MIN_PASSWORD_LENGTH } from '@ordem/shared'
import { z } from 'zod'

export const emailField = z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.'))
export const passwordField = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use até 72 bytes.')
