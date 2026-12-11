import { z } from 'zod'

export const idSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
export const idParams = z.object({ id: idSchema })
export const nameSchema = z.string().trim().min(2).max(160)
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === '' ? null : value))

export const moneySchema = z
  .union([z.string(), z.number().finite()])
  .transform((value) => String(value).trim().replace(',', '.'))
  .pipe(
    z
      .string()
      .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Informe um valor positivo com até duas casas decimais.'),
  )

export const isoDate = z.iso.datetime({ offset: true }).refine((value) => {
  const year = new Date(value).getUTCFullYear()
  return year >= 1900 && year <= 9998
}, 'Informe uma data entre 1900 e 9998.')
export const queryDate = z.iso
  .date()
  .refine(
    (value) => value >= '1900-01-01' && value <= '9998-12-31',
    'Informe uma data entre 1900 e 9998.',
  )
export const queryFlag = z.enum(['true', 'false']).transform((value) => value === 'true')

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
})

export type PageQuery = z.infer<typeof pageQuery>

export function paging({ page, pageSize }: PageQuery) {
  return { skip: (page - 1) * pageSize, take: pageSize }
}

export function pageResult<T>(items: T[], total: number, { page, pageSize }: PageQuery) {
  return { data: items, meta: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) } }
}
