import { z } from 'zod'

export const emailField = z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.'))
export const passwordField = z
  .string()
  .min(12, 'Use pelo menos 12 caracteres.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use até 72 bytes.')
